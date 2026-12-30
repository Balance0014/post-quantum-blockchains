#!/usr/bin/env python3
"""Submission intake: the first check of a project submission, its labels, one reply that is kept up to date, the daily
re-check, and the alert for a submission nobody has answered.

Everything a submitter writes is untrusted. This file never puts issue text through a shell, never builds a command from it,
repeats it only inside a code span (so no @mention, #link, HTML or Markdown from it is active), caps its length, requests only
public https addresses (never a private, local or metadata address, never X or Reddit), and never copies it into an alert.

What the checks say is fact, never a verdict: the status of a submission is set by a person. The program only reads, replies,
labels and reminds.

  Run by .github/workflows/triage.yml on an issue opened or edited and on a comment by its author:
      python3 scripts/triage.py                      (calls reply_for / publish below)
  Run once a day by .github/workflows/patrol.yml (10:30 Beijing):
      python3 scripts/intake.py --daily --report review.md
  Local dry run (nothing is posted):
      TRIAGE_DRY_RUN=1 GITHUB_EVENT_PATH=event.json python3 scripts/triage.py
"""
import http.client
import ipaddress
import json
import os
import re
import socket
import ssl
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import rules  # noqa: E402  the words and numbers of the rules: data/rules.json

SITE = 'https://balance0014.github.io/post-quantum-blockchains/'
REPO_URL = 'https://github.com/Balance0014/post-quantum-blockchains'
OWNER = 'Balance0014'
MARK = '<!-- pqb-triage:intake -->'
BOT = 'github-actions[bot]'
UA = 'post-quantum-blockchains-intake/1.0 (+https://github.com/Balance0014/post-quantum-blockchains)'

MAX_BODY = 60000     # characters of an issue read at all
MAX_LINKS = 15       # links requested per submission
MAX_URL = 300        # a longer address is not requested
MAX_PAGE = 300000    # bytes read from one page
MAX_FIELD = 80       # characters of a submitter's text repeated in a reply
TIMEOUT = 12
REPLY_DAYS, DECISION_DAYS = 2, 3
ALERT_HOURS = 36     # a submission nobody answered: one daily check (10:30 Beijing), so 36 hours rather than 24
BAR_DAYS, PENDING_DAYS = rules.RULES['numbers']['mainnet_days'], rules.RULES['numbers']['pending_days']

# the labels that show a submitter where the request stands; a person sets the last three, the program the first two
LABELS = {
    'received': ('status: received', 'c5def5', 'Received: the automatic first check ran'),
    'waiting': ('status: waiting for material', 'fbca04', 'Waiting for the submitter: something required is missing'),
    'watch': ('status: pending listing', 'bfd4f2', 'Pending listing: a test of the listing bar is not met yet'),
    'listed': ('status: listed', '0e8a16', 'Listed'),
    'declined': ('status: declined', 'b60205', 'Declined: the reply names the rule'),
}
AUTO = {LABELS['received'][0], LABELS['waiting'][0]}   # the program changes only these; a person's label is never touched
STATUS_NAMES = {l[0] for l in LABELS.values()}

# Blocked on purpose, whatever the submitter writes (the same rule as scripts/check_links.py, plus Reddit)
NEVER = {'x.com', 'www.x.com', 'mobile.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com', 't.co', 'api.x.com',
         'reddit.com', 'www.reddit.com', 'old.reddit.com', 'np.reddit.com', 'redd.it'}
LOCAL_TLDS = ('.local', '.localhost', '.internal', '.lan', '.home', '.corp', '.intranet', '.private', '.test', '.example', '.invalid')

HEADINGS = {  # form heading -> key, in English and Chinese
    'name': ('Project name and ticker', '项目名称和代码'), 'links': ('Website and code repository', '官网和代码仓库'),
    'category': ('What is it?', '这是什么？'), 'status': ('Deployment status of the post-quantum feature', '抗量子功能部署到哪一步'),
    'responsible': ('Who is responsible for the project?', '谁负责这个项目？'), 'presale': ('Presale and team tokens', '预售和团队留币'),
    'mainnet': ('Mainnet launch date', '主网上线日期'), 'sources': ('Primary sources', '一手出处'),
    'affiliation': ('Your relationship to the project', '你和这个项目的关系'),
}
EMPTY = {'', '_no response_', 'none', 'n/a', 'na', '-', '无'}
NO_NETWORK = {'none', 'n/a', 'no mainnet', 'not yet', 'not live yet', '无', '没有', '无主网', '还没有', '还没上线', '未上线'}  # what the form tells people to write
RESOURCE_WORDS = ('wallet', 'library', 'sdk', 'standard', 'proposal', 'research', '钱包', '库', '标准', '提案', '研究')


# ---------- untrusted text ----------

def clean(text, n=MAX_FIELD):
    """One line of at most n characters with no control, invisible or bidirectional characters: fit to show inside a code span."""
    t = unicodedata.normalize('NFKC', text or '')
    t = ''.join(ch for ch in t if unicodedata.category(ch) not in ('Cc', 'Cf', 'Cs', 'Co', 'Cn') or ch in ' ')
    t = re.sub(r'\s+', ' ', t).strip().replace('`', "'")
    return t[:n] + ('…' if len(t) > n else '')


def code(text, n=MAX_FIELD):
    """Submitter text for a reply: cleaned, in a code span, so nothing in it is a mention, a link, HTML or Markdown."""
    c = clean(text, n)
    return f'`{c}`' if c else ''


def is_zh(text):
    t = text or ''
    return sum(1 for ch in t if '一' <= ch <= '鿿') >= 6 or any(h in t for _, h in (v for v in HEADINGS.values()))


def read_body(body):
    return re.sub(r'<!--.*?-->', '', (body or '')[:MAX_BODY], flags=re.S)


def parse(body):
    """{key: text} of the form's answers. Tolerant: a missing, renamed or deleted heading gives an empty answer, never an error."""
    body = read_body(body)
    out = {}
    parts = re.split(r'(?m)^###[ \t]+(.*?)[ \t]*$', body)
    for i in range(1, len(parts) - 1, 2):
        head, text = parts[i].strip().lower(), parts[i + 1].strip()
        for key, names in HEADINGS.items():
            if head in {n.lower() for n in names}:
                out.setdefault(key, text)
    return out


def blank(x):
    return clean(x or '', 400).lower() in EMPTY


# ---------- addresses: which may be requested ----------

URL_RE = re.compile(r'https?://[^\s<>()\[\]"\'`|]+', re.I)


def urls_in(text):
    seen = []
    for u in URL_RE.findall(read_body(text)):
        u = u.rstrip('.,;:!?*_')
        if u and u not in seen:
            seen.append(u)
    return seen


# What the submitter says of a link that is closed on purpose ("market.html now returns HTTP 404"): the words between it and the next link or the end of its line
GONE_RE = re.compile(r'\b(?:404|410)\b|\bnot found\b|\bno longer (?:exists?|online|available|up)\b|\b(?:is|are|was|were|has been|have been) (?:now |since |permanently )*(?:gone|offline|shut down|closed|removed|deleted|taken down)\b'
                     r'|已(?:经)?(?:下线|关闭|关停|删除|撤下)|打不开|不再(?:开放|提供)', re.I)


def said_gone(url, text):
    """Does the submitter say, right after the link, that this page is closed? Then that it does not open is what they told us, not missing material."""
    for m in re.finditer(re.escape(url) + r'(?![\w/-])', read_body(text)):
        after = re.split(r'https?://|\n|[。；;]|[.!?](?=\s)', text and read_body(text)[m.end():m.end() + 120])[0]
        if GONE_RE.search(after):
            return True
    return False


def host_ok(host):
    """True when the host may be requested: a public name, or a public IP address. No local, private, loopback, link-local,
    reserved or metadata address, no name without a dot, no number written as a single integer or in hexadecimal."""
    h = (host or '').lower().strip('.')
    if not h or h in NEVER or '.' not in h or h == 'localhost' or h.endswith(LOCAL_TLDS):
        return False
    if re.fullmatch(r'[0-9x.]+', h) or h.startswith('0x'):
        try:
            ip = ipaddress.ip_address(h)
        except ValueError:
            return False
        return ip.is_global
    try:
        ip = ipaddress.ip_address(h.strip('[]'))
        return ip.is_global
    except ValueError:
        pass
    return bool(re.fullmatch(r'[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+', h))


def classify(url):
    """(ok, reason): may this address be requested? reason is a fixed phrase, never the submitter's text."""
    if len(url) > MAX_URL:
        return False, 'too_long'
    if not url.lower().startswith('https://'):
        return False, 'not_https'
    try:
        p = urllib.parse.urlsplit(url)
        port = p.port
    except ValueError:
        return False, 'bad'
    if p.username or p.password:
        return False, 'bad'
    if port not in (None, 443):
        return False, 'port'
    if (p.hostname or '').lower() in NEVER:
        return False, 'never'
    if not host_ok(p.hostname):
        return False, 'private'
    return True, ''


class _Conn(http.client.HTTPSConnection):
    """Connects to an address already checked to be public, and speaks TLS to the host name (so a name that changes its answer
    between the check and the request cannot send us to a private address)."""
    def __init__(self, host, ip, **kw):
        super().__init__(host, **kw)
        self._ip = ip

    def connect(self):
        sock = socket.create_connection((self._ip, 443), self.timeout)
        self.sock = self._context.wrap_socket(sock, server_hostname=self.host)


def resolve(host):
    ips = []
    for fam, _, _, _, sa in socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM):
        ip = sa[0]
        if not ipaddress.ip_address(ip).is_global:
            return None
        ips.append(ip)
    return ips[0] if ips else None


def fetch(url, want_text=False, hops=3):
    """(state, text): state is 'ok', 'http', 'unreachable', 'blocked'. Never raises. Only public https addresses are requested,
    redirects are followed up to `hops` times and each one is checked again."""
    for _ in range(hops + 1):
        ok, why = classify(url)
        if not ok:
            return 'blocked', ''
        p = urllib.parse.urlsplit(url)
        try:
            ip = resolve(p.hostname)
            if not ip:
                return 'blocked', ''
            conn = _Conn(p.hostname, ip, timeout=TIMEOUT, context=ssl.create_default_context())
            path = (p.path or '/') + ('?' + p.query if p.query else '')
            conn.request('GET', path, headers={'User-Agent': UA, 'Accept': 'text/html,text/plain,application/json;q=0.8,*/*;q=0.1', 'Accept-Encoding': 'identity'})
            r = conn.getresponse()
            if r.status in (301, 302, 303, 307, 308) and r.getheader('Location'):
                url = urllib.parse.urljoin(url, r.getheader('Location'))
                conn.close()
                continue
            body = r.read(MAX_PAGE) if want_text and r.status < 400 else b''
            conn.close()
            return ('ok' if r.status < 400 else 'http'), body.decode('utf-8', 'replace')
        except Exception:  # DNS, timeout, TLS, reset: the site could not be reached, which says nothing about the project
            return 'unreachable', ''
    return 'unreachable', ''


# ---------- the first check ----------

def load(name):
    try:
        return json.loads((ROOT / 'data' / name).read_text(encoding='utf-8'))
    except Exception:
        return {}


def words(text):
    return {w for w in re.findall(r'[a-z0-9]+', unicodedata.normalize('NFKC', text or '').lower()) if len(w) > 1}


def repo_of(url):
    m = re.match(r'https://(?:www\.)?github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)', url or '')
    return (m.group(1) + '/' + m.group(2)).lower().removesuffix('.git') if m else None


def known_entries():
    """Every name we already hold: [(label, status, names, ticker, repos)] from chains, projects and removed."""
    out = []
    for c in load('chains.json').get('chains', []):
        sys.path.insert(0, str(ROOT / 'scripts'))
        import listing as _l
        st = _l.status(c)
        repos = {(c.get('code') or {}).get('repo', '').lower()} - {''}
        out.append((c['name'], st, words(c['name']) | words(c.get('zh_name') or ''), (c.get('ticker') or '').lower(), repos, c['id']))
    for r in load('removed.json').get('removed', []):
        out.append((r['name'], 'removed', words(r['name']), '', set(), r['id']))
    return out


def matches(name_field, repos):
    """Existing entries with the same name, ticker or code repository as the submission: [(name, status, how)]."""
    sub = words(name_field)
    tick = {w for w in re.findall(r'\(([A-Za-z0-9]{2,10})\)', name_field or '')}
    tick = {t.lower() for t in tick}
    found = []
    for nm, st, nw, tk, rp, cid in known_entries():
        how = []
        if nw and (nw <= sub or (sub and sub <= nw and len(sub) >= 1 and len(nw) <= 3)):
            how.append('name')
        if tk and (tk in tick or tk in sub):
            how.append('ticker')
        if repos & rp:
            how.append('repo')
        if how:
            found.append((nm, st, how))
    return found


def mixed_script(text):
    scripts = set()
    for ch in unicodedata.normalize('NFKC', text or ''):
        if ch.isalpha():
            n = unicodedata.name(ch, '')
            scripts.add('latin' if n.startswith('LATIN') else 'cyrillic' if n.startswith('CYRILLIC') else 'greek' if n.startswith('GREEK') else 'cjk' if 'CJK' in n else 'other')
    return len(scripts - {'cjk'}) > 1


def parse_date(text):
    """A mainnet date from a form answer: a date, 'none' (no mainnet), or None when it cannot be read."""
    t = clean(text, 60).lower()
    if t in NO_NETWORK:
        return 'none'
    m = re.search(r'(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})', t)
    if m:
        try:
            return date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        except ValueError:
            return None
    return None


def checks(issue, fetcher=fetch, today=None, extra_text=''):
    """The facts about one submission, as data: {links, name, matches, missing, mainnet, kind, ...}. No verdicts."""
    today = today or datetime.now(timezone.utc).date()
    body = issue.get('body') or ''
    f = parse(body)
    zh = is_zh(body)
    every = urls_in(body + '\n' + extra_text)
    shown = every[:MAX_LINKS]
    rows = []
    for u in shown:
        ok, why = classify(u)
        if not ok:
            rows.append((u, {'not_https': 'not_https', 'never': 'x'}.get(why, 'skipped')))  # 'x': X or Reddit, which turn programs away; that is our limit, nothing is missing
            continue
        st, _ = fetcher(u)
        rows.append((u, 'opened' if st == 'ok' else 'retry' if st != 'http' else 'said' if said_gone(u, body + '\n' + extra_text) else 'not_found'))
    repos = {r for r in (repo_of(u) for u in every) if r}
    name = f.get('name', '')
    required = [k for k in ('name', 'links', 'responsible', 'presale', 'mainnet') if blank(f.get(k)) and not (k == 'mainnet' and f.get(k) and parse_date(f[k]) == 'none')]
    chosen = [k for k in ('category', 'status') if blank(f.get(k))]
    resource = any(w in (f.get('category') or '').lower() for w in RESOURCE_WORDS)
    upgrade = 'existing chain' in (f.get('category') or '').lower() or '已上线的老链' in (f.get('category') or '')
    md = parse_date(f.get('mainnet', ''))
    mn = {'state': 'blank'}
    if md == 'none' or not blank(f.get('mainnet')):  # 0.7.53: "none" is what the form asks for, and was read as no answer
        if md == 'none':
            mn = {'state': 'none'}
        elif md is None:
            mn = {'state': 'unreadable'}
        else:
            days = (today - md).days
            mn = {'state': 'future' if days < 0 else 'enough' if days >= BAR_DAYS else 'short', 'days': days, 'on': (md + timedelta(days=BAR_DAYS)).isoformat(), 'date': md.isoformat()}
    return {'zh': zh, 'fields': f, 'links': rows, 'extra_links': max(0, len(every) - len(shown)), 'name': name, 'matches': matches(name, repos),
            'required': required, 'chosen': chosen, 'resource': resource, 'upgrade': upgrade, 'mainnet': mn, 'mixed': mixed_script(name),
            'testnet': 'testnet' in (f.get('status') or '').lower() or '测试网' in (f.get('status') or ''),
            'own_team': any(w in (f.get('affiliation') or '').lower() for w in ('work on or for', '项目方', '为这个项目工作', '我在这个项目')) or 'work on' in (f.get('affiliation') or '').lower()}


def gaps(c):
    """What the submitter can still supply, as codes (drives the label and the 'waiting' wording)."""
    g = list(c['required'])
    g += ['links_open' for _, s in c['links'] if s in ('not_found', 'not_https', 'skipped')][:1]
    if not c['links'] and 'links' not in g:
        g.append('links')
    if c['mainnet']['state'] in ('unreadable', 'future'):
        g.append('mainnet_date')
    g += c['chosen']
    return g


# ---------- the reply ----------

T = rules.fill_doc({
    'en': {
        'hello': 'Thanks for the submission. You will get the result within {d} days. This is the only automatic reply; it updates itself when you edit this issue. Rules: [how a project gets listed]({site}listing/).',
        'bar': '',
        'verify_h': '',
        'verify': "If you are on the project's team, put `{v}` on its website or official repository, then edit this issue; otherwise ignore this.",
        'checks_h': "**Automatic checks** (these state facts only; they don't decide anything):",
        'links_none': '- Links: none found. Please add the website and the code repository by editing the issue.',
        'links_n': '- Links: {ok} of {n} opened.',
        'links_retry': '  - Could not be opened just now, so we will try again: {u}',
        'links_nf': '  - The page did not open (it answered "not found" or an error): {u}',
        'links_said': '  - Closed, as you wrote: {u}',
        'links_x': '  - Not opened by this program (X and Reddit turn programs away); a person looks at it: {u}',
        'links_bad': '  - Not requested (not an https address, or not a public address): {u}',
        'links_more': '  - Only the first {n} links were checked.',
        'name_none': '- Name and ticker: no match with an entry we already hold.',
        'name_hit': '- Name and ticker: possible match with {x}. If this is the same project, say what is new; if it is a different project, say how it differs.',
        'name_repo': '- Code repository: the same repository is already the code of {x}.',
        'mixed': '- Name: it mixes characters from more than one writing system, so a person will look at it.',
        'req_ok': '- Required answers: all filled in.',
        'req_miss': '- Required answers missing: {x}. Please edit the issue and fill them in.',
        'mn_enough': '- Mainnet: launched on {date}, which is {days} days ago ({{mainnet_days}} needed).',
        'mn_short': '- Mainnet: launched on {date}, which is {days} days ago. {{mainnet_days}} days are reached on {on}.',
        'mn_none': '- Mainnet: you wrote that there is none. A wallet, library, standard or paper goes to the resources list; a network without a mainnet can be pending listing at most.',
        'mn_bad': '- Mainnet: the date could not be read. Please write it as year-month-day, for example 2026-03-01.',
        'mn_future': '- Mainnet: the date is in the future, so there is no mainnet yet. A project without a mainnet can be pending listing at most.',
        'mn_blank': '- Mainnet: no date given.',
        'upgrade': "- Type: an existing chain adding post-quantum signatures. It is judged as a chain that needs an upgrade; the {{mainnet_days}}-day test counts the mainnet's age, not the age of the post-quantum feature.",
        'resource': '- Type: this looks like a wallet, library, standard or paper. The {{mainnet_days}}-day point does not apply; it goes to the [resources list]({repo}/blob/main/docs/resources.md).',
        'testnet': '- Status: testnet only. A project without a mainnet can be pending listing at most.',
        'dup': '- Possible duplicate: this looks like the same project as {x}; the first submission is the one we follow.',
        'owner': '- Who submitted: {x}',
        'gap_names': {'name': 'project name and ticker', 'links': 'website and code repository', 'responsible': 'who is responsible', 'presale': 'presale and team tokens',
                      'mainnet': 'mainnet launch date', 'category': 'what it is', 'status': 'deployment status'},
        'step': 'To add material, edit this issue or reply with links. Current step: **{l}**.',
        'step_nolabel': 'To add material, edit this issue or reply with links.',
        'again': '',
        'time': 'Last checked: {t} UTC.',
    },
    'zh': {
        'hello': '谢谢提交。{d} 天内给你结果。这是唯一一条自动回复，你编辑这条 issue 时它会自己更新。规则：[怎样才能被收录]({site}zh/listing/)。',
        'bar': '',
        'verify_h': '',
        'verify': '如果你是项目团队的成员，请把 `{v}` 放到项目官网或官方代码仓库，然后编辑这条 issue；不是的话可以不管这一句。',
        'checks_h': '**自动初查**（只写事实，不做结论）：',
        'links_none': '- 链接：没有找到。请编辑 issue，补上官网和代码仓库。',
        'links_n': '- 链接：{n} 个里 {ok} 个打得开。',
        'links_retry': '  - 刚才没能打开，我们会再试：{u}',
        'links_nf': '  - 页面没能打开（返回「找不到」或错误）：{u}',
        'links_said': '  - 已关闭，和你写的一样：{u}',
        'links_x': '  - 程序没有去读（X 和 Reddit 不让程序读），由人来看：{u}',
        'links_bad': '  - 没有请求（不是 https 地址，或不是公网地址）：{u}',
        'links_more': '  - 只检查了前 {n} 个链接。',
        'name_none': '- 名称和代码：和我们已有的条目没有重名。',
        'name_hit': '- 名称和代码：可能和 {x} 重复。如果是同一个项目，请写清新增的内容；如果不是，请写清区别。',
        'name_repo': '- 代码仓库：同一个仓库已经是 {x} 的代码。',
        'mixed': '- 名称：混用了不止一种文字的字符，会有人来看一下。',
        'req_ok': '- 必填项：都已填写。',
        'req_miss': '- 缺少必填项：{x}。请编辑 issue 补上。',
        'mn_enough': '- 主网：{date} 上线，至今 {days} 天（需要 {{mainnet_days}} 天）。',
        'mn_short': '- 主网：{date} 上线，至今 {days} 天，满 {{mainnet_days}} 天要到 {on}。',
        'mn_none': '- 主网：你写的是没有主网。钱包、代码库、标准或论文进资源清单；没有主网的网络最多进待收录名单。',
        'mn_bad': '- 主网：日期没能读出来。请写成年-月-日，例如 2026-03-01。',
        'mn_future': '- 主网：日期在未来，说明还没有主网。没有主网的项目最多进待收录名单。',
        'mn_blank': '- 主网：没有填日期。',
        'upgrade': '- 类型：已上线的老链正在加入抗量子签名。按「需要升级」的链评估；{{mainnet_days}} 天检验算主网运行多久，不是抗量子功能上线多久。',
        'resource': '- 类型：看起来是钱包、代码库、标准或论文，不适用 {{mainnet_days}} 天这一条，进[资源清单]({repo}/blob/main/docs/resources.md)（英文）。',
        'testnet': '- 状态：只有测试网。没有主网的项目最多进待收录名单。',
        'dup': '- 可能重复：看起来和 {x} 是同一个项目，以第一条为准。',
        'owner': '- 提交人：{x}',
        'gap_names': {'name': '项目名称和代码', 'links': '官网和代码仓库', 'responsible': '谁负责', 'presale': '预售和团队留币',
                      'mainnet': '主网上线日期', 'category': '这是什么', 'status': '部署状态'},
        'step': '要补材料，编辑这条 issue 或回复链接就行。现在的步骤：**{l}**（{z}）。',
        'step_nolabel': '要补材料，编辑这条 issue 或回复链接就行。',
        'again': '',
        'time': '最近检查：{t} UTC。',
    },
})


def verify_line(number):
    return f'pqb-verify-{number}'


def entry_words(m, lang):
    nm, st, how = m
    label = {'listed': ('listed', '已收录'), 'watch': ('pending listing', '待收录'), 'removed': ('removed', '已移出')}[st][1 if lang == 'zh' else 0]
    return f'{code(nm)} ({label})'


def reply_text(issue, c, phrase=None, labeled=True, now=None, step=None):
    """The one reply: facts from checks(), the verification line and the label note. All submitter text is inside code spans."""
    lang = 'zh' if c['zh'] else 'en'
    t = T[lang]
    n = issue.get('number', 0)
    L = [t['hello'].format(d=DECISION_DAYS, site=SITE), '', t['verify'].format(v=verify_line(n)), '']
    if phrase:
        L += [phrase, '']
    L += [t['checks_h'], '']
    rows = c['links']
    if not rows:
        L.append(t['links_none'])
    else:
        ok = sum(1 for _, s in rows if s == 'opened')
        L.append(t['links_n'].format(ok=ok, n=sum(1 for _, s in rows if s not in ('x', 'said'))))
        for u, s in rows:
            if s == 'retry':
                L.append(t['links_retry'].format(u=code(u, MAX_URL)))
            elif s == 'not_found':
                L.append(t['links_nf'].format(u=code(u, MAX_URL)))
            elif s == 'said':
                L.append(t['links_said'].format(u=code(u, MAX_URL)))
            elif s == 'x':
                L.append(t['links_x'].format(u=code(u, 120)))
            elif s in ('not_https', 'skipped'):
                L.append(t['links_bad'].format(u=code(u, 120)))
        if c['extra_links']:
            L.append(t['links_more'].format(n=MAX_LINKS))
    repo_hits = [m for m in c['matches'] if 'repo' in m[2]]
    name_hits = [m for m in c['matches'] if m[2] != ['repo']]
    L.append(t['name_hit'].format(x=', '.join(entry_words(m, lang) for m in name_hits[:3])) if name_hits else t['name_none'])
    if repo_hits:
        L.append(t['name_repo'].format(x=', '.join(entry_words(m, lang) for m in repo_hits[:3])))
    if c.get('dups'):
        L.append(t['dup'].format(x=', '.join(f'#{int(x)}' for x in c['dups'][:3])))
    if c['mixed']:
        L.append(t['mixed'])
    if c['required'] or c['chosen']:
        miss = [t['gap_names'][k] for k in c['required'] + c['chosen']]
        L.append(t['req_miss'].format(x='；'.join(miss) if lang == 'zh' else '; '.join(miss)))
    else:
        L.append(t['req_ok'])
    m = c['mainnet']
    if c.get('upgrade'):
        L.append(t['upgrade'])
    if c['resource']:
        L.append(t['resource'].format(repo=REPO_URL))
    elif m['state'] in ('enough', 'short'):
        L.append(t['mn_' + m['state']].format(date=m['date'], days=m['days'], on=m.get('on', '')))
    else:
        L.append(t['mn_' + {'none': 'none', 'unreadable': 'bad', 'future': 'future', 'blank': 'blank'}[m['state']]])
    if c['testnet']:
        L.append(t['testnet'])
    L.append('')
    key = step or ('waiting' if gaps(c) else 'received')  # `step`: the one a person chose (person_step)
    L.append(t['step'].format(l=LABELS[key][0], z={'waiting': '等待材料', 'received': '已收到'}[key]) if labeled else t['step_nolabel'])
    L.append(t['time'].format(t=(now or datetime.now(timezone.utc)).strftime('%Y-%m-%d %H:%M')))
    return MARK + '\n' + '\n'.join(L)


def wanted_label(c):
    return LABELS['waiting'][0] if gaps(c) else LABELS['received'][0]


# ---------- GitHub ----------

class Api:
    """The few GitHub calls this needs, with the repository's own GITHUB_TOKEN. A failure is retried, then reported as None."""
    def __init__(self, repo=None, token=None):
        self.repo = repo or os.environ.get('GITHUB_REPOSITORY', 'Balance0014/post-quantum-blockchains')
        self.token = token or os.environ.get('GITHUB_TOKEN', '')

    def call(self, method, path, body=None, tries=3):
        url = path if path.startswith('https://api.github.com/') else f'https://api.github.com/repos/{self.repo}{path}'
        for k in range(tries):
            req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None,
                                         headers={'Authorization': 'Bearer ' + self.token, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
                                                  'User-Agent': UA, 'Content-Type': 'application/json'})
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    raw = r.read()
                    return json.loads(raw) if raw else {}
            except urllib.error.HTTPError as e:
                if e.code in (401, 403, 404, 422) and e.code != 403:
                    return None
                if e.code == 403 and k == tries - 1:
                    return None
            except Exception:
                pass
            time.sleep(2 * (k + 1))
        return None

    def pages(self, path, limit=5):
        out = []
        for p in range(1, limit + 1):
            r = self.call('GET', f'{path}{"&" if "?" in path else "?"}per_page=100&page={p}')
            if r is None:
                return None  # a failed read is not an empty list: the caller must not act on it
            out += r
            if len(r) < 100:
                break
        return out


def is_bot(u):
    u = u or {}
    return u.get('type') == 'Bot' or (u.get('login') or '').lower().endswith('[bot]')


def is_maintainer(u, assoc=None):
    return (u or {}).get('login', '').lower() == OWNER.lower() or (assoc or '') in ('OWNER', 'MEMBER', 'COLLABORATOR')


def ensure_label(api, key):
    name, color, desc = LABELS[key]
    r = api.call('POST', '/labels', {'name': name, 'color': color, 'description': desc})
    return r is not None or True  # 422 means it exists already; the add below tells the truth


def set_status_label(api, issue, want, current):
    """Put `want` on the issue and take the other program-set status off. A label a person set is never changed. True when it is on."""
    names = {l['name'] for l in current}
    if names & (STATUS_NAMES - AUTO):
        return True  # a person has set the step
    key = next(k for k, l in LABELS.items() if l[0] == want)
    ensure_label(api, key)
    if want not in names:
        if api.call('POST', f"/issues/{issue['number']}/labels", {'labels': [want]}) is None:
            return False
    for other in AUTO - {want}:
        if other in names:
            api.call('DELETE', f"/issues/{issue['number']}/labels/{urllib.parse.quote(other)}")
    return True


def person_step(api, issue, comments):
    """The step ('received' or 'waiting') a person of ours put on the issue, while the submitter has added nothing since; None when the program decides.
    30 December: #236 was answered and set to "waiting for material" by hand; three hours later the daily re-check put "received" back, as every field
    of the form was filled in. It reads only the form; what we asked for in our answer it cannot know. A submitter's edit runs handle_event at once,
    and a comment of theirs after our label hands the step back to the daily run too. '' when the history could not be read: then nothing is touched."""
    on = {l['name'] for l in issue.get('labels') or []} & AUTO
    if not on:
        return None
    ev = api.pages(f"/issues/{issue['number']}/events")
    if ev is None:
        return ''
    last = max((e for e in ev if e.get('event') == 'labeled' and (e.get('label') or {}).get('name') in on), key=lambda e: e['created_at'], default=None)
    if not last or is_bot(last.get('actor')):
        return None
    author = (issue.get('user') or {}).get('login')
    if any((c.get('user') or {}).get('login') == author and c['created_at'] > last['created_at'] for c in comments):
        return None
    return next(k for k, l in LABELS.items() if l[0] == last['label']['name'])


def _no_time(text):
    return re.sub(r'\n[^\n]*(?:Last checked|最近检查)[^\n]*\s*$', '', (text or '').strip())


def keep_reply(api, number, text):
    """Edit our reply on the issue, or post it when there is none; returns 'edited', 'posted', 'same' or None."""
    cs = api.pages(f'/issues/{number}/comments')
    if cs is None:
        return None
    mine = next((c for c in cs if (c.get('user') or {}).get('login') == BOT and (c.get('body') or '').startswith(MARK)), None)
    if mine:
        if _no_time(mine['body']) == _no_time(text):
            return 'same'  # only the "last checked" time differs: leave the comment alone
        return 'edited' if api.call('PATCH', f"/issues/comments/{mine['id']}", {'body': text}) is not None else None
    return 'posted' if api.call('POST', f'/issues/{number}/comments', {'body': text}) is not None else None


def author_links(comments, author):
    """Text of the issue author's own comments (new links come this way); never a bot's or someone else's."""
    return '\n'.join((c.get('body') or '')[:MAX_BODY] for c in comments or [] if (c.get('user') or {}).get('login') == author and not is_bot(c.get('user')))


def duplicates(api, issue, c):
    """Other open submissions that look like the same project: the numbers only."""
    open_ = api.pages('/issues?state=open&labels=' + urllib.parse.quote('project submission')) if api else None
    out = []
    mine = words(c['name'])
    for o in open_ or []:
        if o.get('number') == issue.get('number') or 'pull_request' in o or o.get('number', 0) > issue.get('number', 0):
            continue
        theirs = words(parse(o.get('body') or '').get('name', ''))
        same_repo = {r for r in (repo_of(u) for u in urls_in(o.get('body') or '')) if r} & {r for r in (repo_of(l[0]) for l in c['links']) if r}
        if (mine and theirs and (mine <= theirs or theirs <= mine) and len(mine & theirs) >= 1) or same_repo:
            out.append(o['number'])
    return out


def handle_event(event, name, api, dry=False, fetcher=fetch):
    """The triage of one submission event (issue opened or edited, or a comment by its author). Returns the reply text."""
    issue = event['issue']
    sender = event.get('sender') or {}
    author = (issue.get('user') or {}).get('login')
    if is_bot(sender) or is_bot(issue.get('user')) or is_maintainer(issue.get('user'), issue.get('author_association')):
        return None  # a bot's or the maintainer's own issue is not a submission to answer
    if name == 'issue_comment' and ((event.get('comment') or {}).get('user') or {}).get('login') != author:
        return None
    if name == 'issues' and event.get('action') == 'edited' and sender.get('login') != author:
        return None
    extra = ''
    comments = api.pages(f"/issues/{issue['number']}/comments") if (api and not dry) else (event.get('_comments') or [])
    if comments:
        extra = author_links(comments, author)
    c = checks(issue, fetcher=fetcher, extra_text=extra)
    c['dups'] = duplicates(api, issue, c) if (api and not dry) else []
    labeled = True
    if not dry:
        labeled = set_status_label(api, issue, wanted_label(c), issue.get('labels') or [])
    text = reply_text(issue, c, labeled=labeled)
    if not dry:
        r = keep_reply(api, issue['number'], text)
        print('reply:', r)
        if r is None:  # 0.7.61: nobody was told: the run was green and the submitter had no answer. A failed run raises an alert (ops-alert.yml)
            raise SystemExit(f"the automatic reply on #{issue['number']} could not be written")
    return text


# ---------- the daily run ----------

def ts(s):
    return datetime.strptime(s, '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)


def pending_wait(issue, comments):
    """(since, key) when an outside person is waiting for a maintainer: the time of their latest message after the maintainers'
    latest reply. None when nobody is waiting (a bot's, the maintainer's own, or an answered thread)."""
    if is_bot(issue.get('user')) or is_maintainer(issue.get('user'), issue.get('author_association')):
        return None
    events = [(ts(issue['created_at']), 'ext')]
    for c in comments:
        u = c.get('user')
        if is_bot(u):
            continue
        events.append((ts(c['created_at']), 'maint' if is_maintainer(u, c.get('author_association')) else 'ext'))
    events.sort()
    last_m = max((t for t, k in events if k == 'maint'), default=None)
    last_e = max(t for t, k in events if k == 'ext')
    if last_m and last_m > last_e:
        return None
    return last_e, last_e.strftime('%Y%m%d%H%M')


ALERT_TITLE = 'Submission waiting for a reply: #{n}'
ALERT_LABEL = 'ops'


def alert_text(n, hours):
    """The alert never quotes the submission: a number, a link and the hours only."""
    return (f'Submission #{int(n)} ({REPO_URL}/issues/{int(n)}) has had no reply from a maintainer for {int(hours)} hours (the limit is {ALERT_HOURS}).\n\n'
            f'Reply on the submission. This issue closes itself after the reply.')


def daily(api, today=None, fetcher=fetch, report=None):
    now = datetime.now(timezone.utc)
    lines = []
    issues = api.pages('/issues?state=open&labels=' + urllib.parse.quote('project submission'))
    if issues is None:
        print('could not read the open submissions; nothing was changed')
        return write_report(report, ['- The open submissions could not be read this morning: look at them by hand, someone may be waiting.'] + review_lines(today))  # these come from the data, so they never wait for GitHub
    alerts = api.pages('/issues?state=all&labels=' + ALERT_LABEL) or []
    seen_keys = set()
    for a in alerts:
        m = re.search(r'<!-- pqb-alert:(\d+):(\d+) -->', a.get('body') or '')
        if m and (a.get('user') or {}).get('login') == BOT:
            seen_keys.add((int(m.group(1)), m.group(2)))
    made = 0
    for issue in issues:
        if 'pull_request' in issue:
            continue
        n = issue['number']
        comments = api.pages(f'/issues/{n}/comments')
        if comments is None:  # never an alert on a guess, and never silence either
            lines.append(f'- #{n}: its comments could not be read this morning: look by hand whether someone is waiting: {REPO_URL}/issues/{n}')
            continue
        wait = pending_wait(issue, comments)
        if wait:
            since, key = wait
            hours = (now - since).total_seconds() / 3600
            if hours >= ALERT_HOURS and (n, key) not in seen_keys and made < 5:
                body = alert_text(n, hours) + f'\n\n<!-- pqb-alert:{n}:{key} -->'
                api.call('POST', '/labels', {'name': ALERT_LABEL, 'color': 'B60205', 'description': 'A scheduled workflow failed or a submission waits'})
                if api.call('POST', '/issues', {'title': ALERT_TITLE.format(n=n), 'body': body, 'labels': [ALERT_LABEL]}) is not None:
                    made += 1
                    print(f'alert opened for #{n}')
        # the daily re-check: new facts, the verification line, the label and the reply (never the issue's own text)
        author = (issue.get('user') or {}).get('login')
        if is_bot(issue.get('user')) or is_maintainer(issue.get('user'), issue.get('author_association')):
            continue
        c = checks(issue, fetcher=fetcher, extra_text=author_links(comments, author))
        c['dups'] = duplicates(api, issue, c)
        phrase = verify_report(issue, c, fetcher)
        step = person_step(api, issue, comments)
        if step == '':
            print(f'#{n}: could not read who set the label; left as it is')
            continue
        labeled = True if step else set_status_label(api, issue, wanted_label(c), issue.get('labels') or [])
        r = keep_reply(api, n, reply_text(issue, c, phrase=phrase['line'], labeled=labeled, step=step))
        print(f'#{n}: reply {r}')
        if r is None:
            lines.append(f'- #{n}: the automatic reply could not be brought up to date this morning: {REPO_URL}/issues/{n}')
        if not gaps(c) and phrase['found']:
            lines.append(f'- #{n}: the required answers are in, the mainnet date is acceptable and the verification line was found. Ready for a person to review: {REPO_URL}/issues/{n}')
        elif not gaps(c) and not c['own_team']:
            lines.append(f'- #{n}: the required answers are in (not submitted by the project, so no verification line is needed). Ready for a person to review: {REPO_URL}/issues/{n}')
    # alerts close themselves when the submission is answered or closed
    open_alerts = [a for a in alerts if a.get('state') == 'open' and (a.get('user') or {}).get('login') == BOT and (a.get('title') or '').startswith('Submission waiting for a reply: #')]
    by_num = {i['number']: i for i in issues}
    for a in open_alerts:
        try:
            n = int(a['title'].rsplit('#', 1)[1])
        except ValueError:
            continue
        iss = by_num.get(n)
        answered = iss is None
        if iss is not None:
            cs = api.pages(f'/issues/{n}/comments')
            if cs is None:
                continue
            answered = pending_wait(iss, cs) is None
        if answered:
            api.call('PATCH', f"/issues/{a['number']}", {'state': 'closed', 'state_reason': 'completed'})
            api.call('POST', f"/issues/{a['number']}/comments", {'body': f'Answered or closed: #{n}.'})
            print(f'alert for #{n} closed')
    return write_report(report, lines + review_lines(today))


def write_report(report, lines):
    if report:
        Path(report).write_text('\n'.join(['## Listing: for a person to review', ''] + lines) + '\n' if lines else '', encoding='utf-8')
    return 0


def verify_report(issue, c, fetcher=fetch):
    """Is the verification line on any page the submitter linked? Only 'found' or 'not found', per host; https only."""
    phrase = verify_line(issue['number'])
    found, tried = [], 0
    targets = []
    for u, s in c['links']:
        if s in ('opened', 'retry'):
            targets.append(u)
            r = repo_of(u)
            if r:
                targets.append(f'https://raw.githubusercontent.com/{r}/HEAD/README.md')
    for u in targets[:MAX_LINKS * 2]:
        st, text = fetcher(u, True) if fetcher is fetch else fetcher(u)
        tried += 1
        if st == 'ok' and phrase in (text or ''):
            found.append(urllib.parse.urlsplit(u).hostname)
    lang = 'zh' if c['zh'] else 'en'
    if found:
        line = (f'- 验证语：已在 {code(found[0])} 找到。' if lang == 'zh' else f'- Verification line: found on {code(found[0])}.')
    elif not c['own_team']:
        line = '- 验证语：非项目方提交，不适用。' if lang == 'zh' else '- Verification line: not submitted by the project, so it does not apply.'
    else:
        line = '- 验证语：在你给的页面上没有找到。' if lang == 'zh' else '- Verification line: not found on the pages you linked.'
    return {'found': bool(found), 'line': line}


def review_lines(today=None):
    """Reminders for a person from the data: a chain whose 90 days of mainnet can now be confirmed, a watch of 90 days, a chain
    pending listing now in the top 200."""
    sys.path.insert(0, str(ROOT / 'scripts'))
    import listing
    today = today or datetime.now(timezone.utc).date()
    chains = load('chains.json').get('chains', [])
    out = []
    for c in listing.due(chains, today.isoformat()):  # every morning until a person has decided
        out.append(f"- {c['name']} ({c['id']}): its mainnet could reach {BAR_DAYS} days on {c['listing']['eligible_on']}. Check at the source that it has run without a restart since it started, then check the other two tests: it is listed only when all three pass. Otherwise move `eligible_on` in data/chains.json. Its page needs no edit until then.")
    for c in listing.watching(chains):
        since = date.fromisoformat(c['listing']['since'])  # listing.watching() = the chains still pending (a blocking test missing)
        if (today - since).days >= PENDING_DAYS:
            out.append(f"- {c['name']}: pending listing for {(today - since).days} days (since {since}). Check it once more against all three tests. If it still falls short it stays pending; it leaves only for a reason under Removal.")
    for cid, rank in listing.top_review(chains):
        out.append(f'- {cid}: pending listing and now #{rank} by market cap, inside the top {listing.TOP_N}. Review it; its status does not change by itself.')
    return out


def main(argv):
    if '--daily' in argv:
        rep = argv[argv.index('--report') + 1] if '--report' in argv else None
        return daily(Api(), report=rep)
    print(__doc__)
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv))
