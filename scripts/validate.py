#!/usr/bin/env python3
"""Check data consistency and generated files; this does not audit cryptography."""
import hashlib
import json
import re
import struct
from datetime import date, datetime, timezone
from html import unescape
from pathlib import Path
from urllib.parse import urlsplit

from export import outputs
from bitcoin_capacity import serialized as capacity_output
import patrol
import stage_triggers
import answer as ANS
import sigline as SGL
import signed_by as SB
import said as SAID_PAIRS
import steps as STEPS
import parts as PARTS
from rank import TOP_N, PENDING_DAYS, overdue

ROOT = Path(__file__).resolve().parents[1]

def nist_level(params):
    """The NIST security category the standards give the parameter set named in params (FIPS 204, FIPS 205, Falcon), or None when none or several are named.
    Hyperliquid's row says only "SHA2-128s", without the scheme."""
    p=params.upper()
    out={{'44':2,'65':3,'87':5}[x] for x in re.findall(r'ML-DSA-(44|65|87)(?!\d)',p)}
    out|={{'512':1,'1024':5}[x] for x in re.findall(r'(?:FALCON|FN-DSA)-(512|1024)(?!\d)',p)}
    out|={{'128':1,'192':3,'256':5}[x] for x in re.findall(r'(?:SLH-DSA|SPHINCS\+?|SHA2|SHAKE|SHA-256|SHAKE256)[-_](128|192|256)[SF](?![A-Z0-9])',p)}
    return out.pop() if len(out)==1 else None


def require(condition, message):
    if not condition:
        raise ValueError(message)

def read(name):
    return json.loads((ROOT/'data'/name).read_text(encoding='utf-8'))

def one_key(file):
    """0.7.60: two branches each added "waves" to share-lines.json; the merge kept both without a word, and the older sentence would have won."""
    def pairs(ps):
        keys=[k for k,_ in ps]
        require(len(keys)==len(set(keys)),f'{file}: the same key twice in one object: {[k for k in keys if keys.count(k)>1][:2]}')
        return dict(ps)
    return pairs

def unique(rows, name):
    ids = [r['id'] for r in rows]
    require(len(ids)==len(set(ids)),f'Duplicate {name} ID')

def validate_research():
    topic = ROOT / 'research/bitcoin-migration/r8-bruter'
    manifest = json.loads((topic/'artifacts.json').read_text(encoding='utf-8'))
    require(manifest['images_unchanged'] is True, 'Original image provenance required')
    for key in ['edition_date','source_edition_date']:
        date.fromisoformat(manifest[key])
    expected = {f"charts/{prefix}{i:02}.{ext}" for prefix in ['r8_Bitcoin_Mobile_EN_','r8_抗量子迁移_中文_'] for i in range(1,5) for ext in ['png','svg']}
    paths = [a['path'] for a in manifest['files']]
    require(len(paths) == len(set(paths)) and set(paths) == expected, 'Original research images missing')
    for artifact in manifest['files']:
        path = (topic/artifact['path']).resolve()
        require(path.is_relative_to(topic), 'Research path escapes topic')
        raw = path.read_bytes()
        require(hashlib.sha256(raw).hexdigest() == artifact['sha256'], f"Research checksum: {artifact['path']}")
        require(artifact['sha256'] == artifact['original_sha256'], 'Image differs from recorded original')
        require(artifact['original_filename'] and artifact['published_edition'].startswith('https://x.com/'), 'Missing image provenance')
        if path.suffix == '.png':
            require(raw[:8] == b'\x89PNG\r\n\x1a\n', 'Invalid PNG')
            require(list(struct.unpack('>II',raw[16:24])) == artifact['dimensions'], 'Original PNG dimensions')
    require((topic/'capacity.json').read_text(encoding='utf-8') == capacity_output(), 'Stale capacity calculation')
    print('OK: 16 unchanged original image files, provenance, dimensions and capacity arithmetic')

STAGE_LABELS=['No public work','Research','Proposal','Testnet','Mainnet opt-in','Mainnet default']
MILESTONE_TYPES={'research','proposal','code','testnet','mainnet','wallet','thirdparty'}
DATE_RE=re.compile(r'^\d{4}(-Q[1-4]|-\d{2}(-\d{2})?)?$')
CJK=re.compile(r'[\u4e00-\u9fff]')
MONTHS=['january','february','march','april','may','june','july','august','september','october','november','december']
MONTH_RE=re.compile(r'\b('+'|'.join(MONTHS)+r'|'+'|'.join(m[:3] for m in MONTHS)+r')\b',re.I)
# Source types in data/sources.json that are primary evidence (code, releases, chain data, specifications).
PRIMARY_TYPES={'pinned source code','pinned source repository','pinned source documentation','project release record',
               'project block explorer','ecosystem block explorer','algorithm specification or reference implementation'}

def numbers(text,english):
    """Numbers of 10 or more in a text, with English month names turned into month numbers."""
    text=re.sub(r'(?<=\d),(?=\d{3})','',text)
    # "4 million" and "400 万" are the same number
    scale=lambda m,k:str(round(float(m.group(1))*k))
    if english:
        text=MONTH_RE.sub(lambda m:str([x[:3] for x in MONTHS].index(m.group(1)[:3].lower())+1),text)
        text=re.sub(r'(\d+(?:\.\d+)?) ?million\b',lambda m:scale(m,10**6),text)
        text=re.sub(r'(\d+(?:\.\d+)?) ?billion\b',lambda m:scale(m,10**9),text)
    else:
        text=re.sub(r'(\d+(?:\.\d+)?) ?万',lambda m:scale(m,10**4),text)
        text=re.sub(r'(\d+(?:\.\d+)?) ?亿',lambda m:scale(m,10**8),text)
    return {int(n) for n in re.findall(r'\d+',text) if int(n)>=10}

def text_pairs(x,path):
    """Every English/Chinese pair in a chain entry: {en, zh}, milestones {name, zh} and latest_step {text, zh}."""
    if isinstance(x,dict):
        for en_key in ('en','name','text'):
            if isinstance(x.get(en_key),str) and isinstance(x.get('zh'),str):
                yield path,x[en_key],x['zh']
                break
        for k,v in x.items():
            yield from text_pairs(v,f'{path}.{k}')
    elif isinstance(x,list):
        for i,v in enumerate(x):
            yield from text_pairs(v,f'{path}[{i}]')

def bilingual(obj,where):
    require(isinstance(obj,dict) and str(obj.get('en') or '').strip() and str(obj.get('zh') or '').strip(),f'Needs English and Chinese text: {where}')

# 0.7.67 (two rules of 31 December, until then only written down): "Good to know" has at most three points, one sentence each; a post is listed only
# when two pages stand behind its account: who is speaking, and that the account is theirs (data/x-accounts.json)
def sentences(text,zh):
    return [s for s in re.split(r'(?<=[。！？])' if zh else r'(?<=[.!?])["”)]?\s+(?=[A-Z0-9"“])',re.sub(r'\b(e\.g|i\.e|vs|No|St|Inc|U\.S)\.',r'\1',text.strip())) if s.strip()]

def watch_long(cid,w):
    return [f'four.watch has at most three sentences, this has {n} ({k}): {cid}' for k in ('en','zh') if (n:=len(sentences(w.get(k) or '',k=='zh')))>3]

X_ACCOUNTS=read('x-accounts.json')['accounts']
NOT_A_SOURCE=re.compile(r'(^|\.)(x|twitter|t|icoholder|coingecko|coinmarketcap|cryptorank|rootdata)\.(com|co)$')
def account_gaps(cid,talk,accounts):
    """Why a post may not be listed: its account has no page that shows who speaks, or none that names the account."""
    have=accounts.get(cid) or {}; out=[]
    for h in sorted({m[1] for t in talk if (m:=re.search(r'x\.com/([^/]+)/status/',t.get('url') or ''))}):
        for k,what in (('person','who is speaking'),('account','that the account is theirs')):
            u=urlsplit((have.get(h) or {}).get(k) or '')
            if u.scheme not in ('https','http') or not u.hostname or NOT_A_SOURCE.search(u.hostname):
                out.append(f'data/x-accounts.json has no page that shows {what} for @{h}; add it or take the posts off: {cid}')
    return out

def https(url,where):
    u=urlsplit(url or '')
    require(u.scheme=='https' and u.hostname and not u.username and not u.password,f'Invalid URL: {where}')

# The timeline lists the chain's key events, dated by the day each happened (docs: 0.7.3 rule B). Our own checks live in
# `checks`, closed-without-merge items in `closed_unmerged`, a chain whose only rows were checks that found nothing has
# `nothing_public`, and a stage 4 chain whose holders get "Yes, if you opt in" names its official wallet or tool in `pq_tool`.
CHECK_TEXT=re.compile(r'checked \d|network check|chain data check',re.I)
# a row whose status opens like this is a standalone negative statement, a check that found nothing, or a closed item
# a timeline row that is only a version release ("Release v2.1.0.", "Qbit Core v1.0.1."): ordinary releases are not
# timeline events (method page, 0.7.3)
VERSION_ONLY=re.compile(r'^(?!.*\b(?:test|main|dev)net)\s*(?:release\s+)?(?:[A-Za-z][\w.-]*\s+){0,3}(?:release\s+)?v?\d+(?:\.\d+){1,3}(?:[-+][\w.]+)?\s*(?:release(?:d)?)?\.?\s*$',re.I)
NEGATIVE_STATUS=re.compile(r'^\s*(closed\b|not on\b|not in\b|not released|nothing\b|no public work|no public progress|no post-quantum content|no pq proposal)',re.I)
YES_EN=re.compile(r'^\s*yes\b',re.I)
YES_ZH=re.compile(r'^\s*(可以|能)[，,：:]')

PQ_CLASSES=('core','usability','none')
PQ_EN=r'quantum|ML-DSA|SLH-DSA|Falcon|XMSS|Dilithium|SPHINCS|ML-KEM'
PQ_ZH=r'抗量子|ML-DSA|SLH-DSA|Falcon|XMSS|Dilithium|SPHINCS|ML-KEM'
# common words a news line may begin with; scripts/site/say.js writes them small after a date ("On 24 December, experimental releases …"): one list, checked below
NEWS_LOW=re.search(r'const NEWS_LOW = /\^\(\?:([A-Za-z|]+)\)',(Path(__file__).resolve().parent/'site/say.js').read_text(encoding='utf-8')).group(1).split('|')
_MID=[]
def midcaps():
    """Words written with a capital inside a sentence somewhere in the data, and the words of the chains' names."""
    if not _MID:
        t=(Path(__file__).resolve().parents[1]/'data/chains.json').read_text(encoding='utf-8')
        names={w for c in json.loads(t)["chains"] for w in c["name"].split()} | {w.capitalize() for c in json.loads(t)["chains"] for w in c["name"].split() if w.isupper()}
        _MID.append(set(re.findall(r"[a-z0-9,;)(] ([A-Z][\w.-]*)",t)) | names)
    return _MID[0]

def sort_day(d):
    """A sortable day for a milestone date: a month counts as its 15th, a quarter as the 15th of its middle month
    (the convention of build_site.day_of and sortKey in app.js)."""
    if re.fullmatch(r'\d{4}-Q[1-4]',d):
        return f'{d[:4]}-{(int(d[-1])-1)*3+2:02d}-15'
    return d if re.fullmatch(r'\d{4}-\d{2}-\d{2}',d) else (d+'-15' if re.fullmatch(r'\d{4}-\d{2}',d) else d+'-07-01')

def timeline_errors(c):
    """Rule B and rule E for one chain entry: a list of messages, empty when the entry passes."""
    cid=c.get('id','?'); out=[]
    ms=c.get('milestones') or []
    dates=[m.get('date') for m in ms]
    # oldest to newest; rows without a date only at the end
    first_none=next((i for i,x in enumerate(dates) if not x),len(dates))
    if any(dates[first_none:]):
        out.append(f'{cid}: a milestone without a date must come after every dated one')
    days=[sort_day(x) for x in dates[:first_none]]
    for i in range(1,len(days)):
        if days[i]<days[i-1]:
            out.append(f'{cid}: milestones out of order ({dates[i-1]} before {dates[i]}); keep them oldest to newest')
    for i,m in enumerate(ms):
        w=f'{cid}.milestones[{i}]'
        status=(m.get('status') or {}).get('en') or ''
        if VERSION_ONLY.match(m.get('name') or ''):
            out.append(f'{w}: {m.get("name")!r} is only a version release; ordinary releases are not timeline events')
        if m.get('checked') is True:
            out.append(f'{w}: our own check is not a milestone; move it to checks')
        for t in (m.get('name') or '',m.get('zh') or '',status):
            if CHECK_TEXT.search(t):
                out.append(f'{w}: text reads like our own check ({CHECK_TEXT.search(t).group(0)!r}); move it to checks')
        if NEGATIVE_STATUS.match(status):
            out.append(f'{w}: status {status!r} marks a negative statement or a closed-without-merge item: delete the row, fold it into its proposal row, or use closed_unmerged')
    # latest_step is the newest dated milestone; without one it has no date, or it is the date of our last check
    ls=c.get('latest_step') or {}
    # 0.7.56: the chain's own step only (answer.own_step): a vault by another company read as if Bitcoin itself could sign that way
    dated=[m for m in ms if m.get('date') and m.get('pq')!='none' and ANS.own_step(m)]
    if dated:
        top=max(sort_day(m['date']) for m in dated)
        if ls.get('date') not in {m['date'] for m in dated if sort_day(m['date'])==top}:
            out.append(f'{cid}: latest_step date {ls.get("date")} is not the newest milestone date {[m["date"] for m in dated if sort_day(m["date"])==top][0]}')
        if ls.get('is_check_date'):
            out.append(f'{cid}: latest_step is a milestone, not a check date')
        # 0.7.29: latest_step.news is a copy of its row's news (the download and the home lead read the copy, the timeline the row);
        # a row corrected without its copy left six chains saying two things, so the copy must equal the news of a row of that date
        if ls.get('news') and ls['news'] not in [m.get('news') for m in dated if m['date']==ls.get('date')]:
            out.append(f'{cid}: latest_step.news differs from the news of its {ls.get("date")} row; copy the row\'s news into latest_step')
    elif ls.get('date'):
        last=max([k.get('date') or '' for k in c.get('checks') or []] or [''])
        if not (ls.get('is_check_date') is True and ls['date']==last):
            out.append(f'{cid}: with no dated milestone, latest_step has no date or is the date of the last check (is_check_date true)')
    for i,k in enumerate(c.get('checks') or []):
        w=f'{cid}.checks[{i}]'
        if not (re.fullmatch(r'\d{4}-\d{2}-\d{2}',k.get('date') or '') and k.get('type') in MILESTONE_TYPES and k.get('grade') in {'primary','official'}
                and (k.get('name') or '').strip() and (k.get('zh') or '').strip() and isinstance(k.get('nothing_found'),bool)
                and urlsplit(k.get('source_url') or '').scheme=='https'):
            out.append(f'{w}: needs date (YYYY-MM-DD), type, grade, name, zh, https source_url and nothing_found true or false')
    np_=c.get('nothing_public')
    if np_ is not None:
        nf=[k for k in c.get('checks') or [] if k.get('nothing_found')]
        if ms or not nf:
            out.append(f'{cid}: nothing_public is only for a chain with no milestones whose checks found nothing')
        elif np_.get('checked')!=max(k['date'] for k in nf):
            out.append(f'{cid}: nothing_public.checked must be the date of the last check that found nothing')
        if 'url' in np_ and urlsplit(np_['url'] or '').scheme!='https':
            out.append(f'{cid}: nothing_public.url must be https')
    elif not ms and (c.get('checks') or []) and all(k.get('nothing_found') for k in c['checks']):
        out.append(f'{cid}: no milestones and every check found nothing: add nothing_public')
    for i,x in enumerate(c.get('closed_unmerged') or []):
        if not ((x.get('name') or '').strip() and (x.get('zh') or '').strip() and re.fullmatch(r'\d{4}-\d{2}-\d{2}',x.get('date') or '')
                and urlsplit(x.get('url') or '').scheme=='https'):
            out.append(f'{cid}.closed_unmerged[{i}]: needs name, zh, date (YYYY-MM-DD, the day it was closed) and an https url')
    # rule E: "Yes, if you opt in" only with an official wallet or tool that a source shows
    t=c.get('pq_tool')
    if t is not None:
        if c.get('stage')!=4:
            out.append(f'{cid}: pq_tool is recorded for stage 4 chains only')
        if not ((t.get('name') or '').strip() and urlsplit(t.get('url') or '').scheme=='https'):
            out.append(f'{cid}: pq_tool needs a name and the https url of the source that shows it')
        # 0.7.30: who can use it decides whether the page may say "Partly" (scripts/answer.py): a wallet, a command, or a developer library only
        if t.get('use') not in ANS.TOOL_USES:
            out.append(f"{cid}: pq_tool.use must say who can use it, one of {', '.join(ANS.TOOL_USES)}")
    elif c.get('stage')==4:
        # 12-23: Aere's timeline said its wallet had opened on mainnet while the page's first sentence still said no wallet was found
        for m in c.get('milestones') or []:
            if m.get('type')=='wallet' and m.get('verified'):
                out.append(f"{cid}: a wallet is on the timeline ({m.get('date')}) but no tool is recorded (pq_tool); record it, or give the entry another type")
        for where,txt in (('holder_can_use_today',c.get('holder_can_use_today')),('four.today',(c.get('four') or {}).get('today'))):
            if txt and (YES_EN.match(txt.get('en') or '') or YES_ZH.match(txt.get('zh') or '')):
                out.append(f'{cid}.{where}: opens with "Yes" but no official wallet or tool is recorded (pq_tool)')
    return out

# The hero's "Why stage N" sentence is read by holders, not developers (0.7.3 rule D): one plain sentence of at most
# BASIS_MAX_WORDS words, with no hex hashes or source file paths. Those details belong in the chain's sources and algo_note.
BASIS_MAX_WORDS=30
BASIS_TECH=re.compile(r'0x[0-9a-f]{6,}|src/|\.(go|cpp|rs|py)\b')

def cited_urls(c, projects=None, sources=None):
    """Every address a chain page shows as evidence: its sources, milestone and check sources, extra sources, and the
    sources of its listed project."""
    out = set()
    for s in c.get('sources') or []:
        out.add(s if isinstance(s, str) else s.get('url'))
    for key in ('milestones', 'checks'):
        for m in c.get(key) or []:
            out.add(m.get('source_url'))
            for x in m.get('extra_sources') or []:
                out.add(x if isinstance(x, str) else x.get('url'))
    for x in c.get('extra_sources') or []:
        out.add(x if isinstance(x, str) else x.get('url'))
    out |= {r.get('since_source') for r in c.get('sig_sets') or []}
    p = (projects or {}).get(c.get('projects_id')) if c.get('projects_id') else None
    for sid in (p or {}).get('sources', []):
        out.add((sources or {}).get(sid, {}).get('url'))
    out.discard(None)
    return out


def basis_cite_errors(c, projects=None, sources=None):
    """12-03: the stage sentence at the top of a chain page must cite a source that supports it. Every chain at stage 2
    or more names that source in basis_cite, with a "supports" line saying what in the source backs the sentence, and
    the source must be one the page already lists as evidence (so a reader finds it in the evidence list too)."""
    b = c.get('basis_cite')
    if not b:
        return [f"{c['id']} is at stage {c['stage']} but has no basis_cite (url + supports) for its stage sentence"] if c.get('stage', 0) >= 2 else []
    out = []
    if not isinstance(b.get('url'), str) or not b['url'].startswith('https://'):
        out.append(f"{c['id']}.basis_cite.url must be an https address")
    lb = b.get('label')  # the link's words (0.7.4: required, so the page never shows a bare "github.com ↗")
    if lb is None:
        out.append(f"{c['id']}.basis_cite.label is missing: name the source in words (en and zh), e.g. \"BIP-360 text\"")
    elif not (isinstance(lb, dict) and all(isinstance(lb.get(k), str) and lb[k].strip() for k in ('en', 'zh'))):
        out.append(f"{c['id']}.basis_cite.label needs English and Chinese text")
    if len((b.get('supports') or '').split()) < 4:
        out.append(f"{c['id']}.basis_cite.supports must say in a few words what in the source backs the stage sentence")
    if b.get('url') not in cited_urls(c, projects, sources):
        out.append(f"{c['id']}.basis_cite.url is not among the chain's sources, milestones or extra sources: {b.get('url')}")
    return out


def basis_parts_errors(c, projects=None, sources=None):
    """0.7.4 (12-09): a stage sentence that makes several claims is cut into basis_parts, each half with the source that
    backs it (a reader opens the link beside the words it supports). The parts, joined, are the stage sentence itself
    (English with spaces, Chinese without), each names its source in words (label) and says what in it backs the words
    (supports), and every source is one the page already lists as evidence."""
    parts = c.get('basis_parts')
    if parts is None:
        return []
    out = []
    if not isinstance(parts, list) or len(parts) < 2:
        return [f"{c['id']}.basis_parts needs two or more parts (one claim with one source is basis_cite alone)"]
    if ' '.join(x.get('en', '') for x in parts) != c['stage_basis']['en'] or ''.join(x.get('zh', '') for x in parts) != c['stage_basis']['zh']:
        out.append(f"{c['id']}.basis_parts joined must be exactly stage_basis (en with spaces, zh without)")
    cited = cited_urls(c, projects, sources)
    for i, x in enumerate(parts):
        lb = x.get('label') or {}
        if not all(isinstance(lb.get(k), str) and lb[k].strip() for k in ('en', 'zh')):
            out.append(f"{c['id']}.basis_parts[{i}].label needs English and Chinese words naming the source")
        if len((x.get('supports') or '').split()) < 4:
            out.append(f"{c['id']}.basis_parts[{i}].supports must say what in the source backs this part")
        if x.get('url') not in cited:
            out.append(f"{c['id']}.basis_parts[{i}].url is not among the chain's sources, milestones or extra sources: {x.get('url')}")
    if c.get('basis_cite') and c['basis_cite'].get('url') != parts[0].get('url'):
        out.append(f"{c['id']}.basis_cite.url must be the first part's source (the CSV and llms.txt cite it)")
    return out


def basis_errors(c):
    """Problems with a chain's stage_basis.en: too many words, or a hash or file path."""
    en=(c.get('stage_basis') or {}).get('en') or ''
    out=[]
    n=len(en.split())
    if n>BASIS_MAX_WORDS:
        out.append(f"{c['id']}.stage_basis.en has {n} words; the hero sentence is at most {BASIS_MAX_WORDS} (move details to sources or algo_note)")
    m=BASIS_TECH.search(en)
    if m:
        out.append(f"{c['id']}.stage_basis.en contains {m.group(0)!r}: hashes and file paths go in sources or algo_note, not the hero sentence")
    return out

X_TYPES={'plan','proposal','release','research','statement'}
# who is speaking (optional; a post without one shows no label): the labels are in scripts/site/app.js (x_role)
X_ROLES={'official','founder_core','proposal_author','researcher','kol','community'}
X_SCHEMES=r'ML-DSA|ML-KEM|SLH-DSA|FN-DSA|Falcon|SPHINCS|Dilithium|XMSS|WOTS|LMS|Kyber|NIST|Rainbow|UOV|SQIsign|lattice'
CJK_RE=re.compile(r'[㐀-鿿豈-﫿]')
X_QUANTUM_EN=re.compile(r'quantum|signature|'+X_SCHEMES,re.I)
X_QUANTUM_ZH=re.compile(r'量子|签名|格密码|哈希签名|'+X_SCHEMES,re.I)
X_POST=re.compile(r'https://(x|twitter)\.com/[A-Za-z0-9_]+/status/\d+')
# An X status ID carries the time the post was made (a "snowflake" ID): milliseconds since the X epoch, shifted left by
# 22 bits. The date a post is listed under must be that UTC date. Read from the stored URL only; x.com is never requested.
X_EPOCH_MS=1288834974657

def x_post_date(url):
    """UTC date (YYYY-MM-DD) at which the X post in this URL was made, from its status ID; None if the URL has no ID."""
    m=re.search(r'/status/(\d+)',url or '')
    if not m:
        return None
    ms=(int(m.group(1))>>22)+X_EPOCH_MS
    return datetime.fromtimestamp(ms/1000,timezone.utc).strftime('%Y-%m-%d')

def x_date_errors(chains):
    """Every listed X post whose date differs from the UTC date in its status ID: (chain, url, stored date, derived date)."""
    out=[]
    for c in chains:
        for t in c.get('x_talk') or []:
            derived=x_post_date(t.get('url'))
            if derived and t.get('date')!=derived:
                out.append((c['id'],t['url'],t.get('date'),derived))
    return out

def validate_chains():
    for f in sorted((ROOT/'data').rglob('*.json')):
        json.loads(f.read_text(encoding='utf-8'),object_pairs_hook=one_key(f.name))
    """data/chains.json feeds the website; data/projects.json stays the list of projects that already use post-quantum signatures."""
    data=read('chains.json')
    chains=data['chains']
    unique(chains,'chain')
    project_ids={p['id'] for p in read('projects.json')['projects']}
    from build_site import CHIPS, banned_words
    projects_by_id={p['id']:p for p in read('projects.json')['projects']}
    # chain icons: one PNG per entry and an entry per PNG, each with the exact https file it was copied from; no icon without a record
    icons=read('icons.json')['icons']; idir=ROOT/'scripts'/'site'/'icons'; ids={c['id'] for c in chains}
    require(set(icons)<=ids,f'icons.json names only listed chains: {sorted(set(icons)-ids)}')
    nets=read('icons.json').get('networks',{})  # layer 2s named on /ethereum-layer-2/, without a page of their own
    require(all(i.startswith('l2-') for i in nets),'icons.json: the id of an entry under "networks" starts with l2-')
    require({f.stem for f in idir.glob('*.png')}==set(icons)|set(nets),'every icon file has an entry in icons.json and every entry has a file')
    # 12-22: 48 chains had no icon and no check noticed (listing a chain never asked for one); now each chain has an icon or a
    # recorded reason it has none, so a new listing without either fails here
    none=read('icons.json').get('none',{})
    require(ids<=set(icons)|set(none),f'every chain has an icon in icons.json or a reason under "none": {sorted(ids-set(icons)-set(none))}')
    require(not set(icons)&set(none),f'icons.json lists a chain both with an icon and under "none": {sorted(set(icons)&set(none))}')
    # 12-22: every chain at stage 2-4 has a daily probe of the signal for its next stage, or the reason none exists
    tp=ROOT/'data'/'stage-triggers.json'
    tbad=stage_triggers.problems(json.loads(tp.read_text(encoding='utf-8')),chains) if tp.exists() else ['data/stage-triggers.json is missing']
    require(not tbad,'Stage triggers (data/stage-triggers.json):\n'+'\n'.join('  '+x for x in tbad[:40]))
    for cid,i in icons.items():
        require(re.fullmatch(r'[A-Za-z0-9-]+',i.get('github') or i.get('gitlab') or '') and (idir/f'{cid}.png').read_bytes()[:8]==b'\x89PNG\r\n\x1a\n',f'icon {cid}: a GitHub organization (or a GitLab group) and a PNG file')
        require(bool(re.fullmatch(r'https://\S+',i.get('src') or '')),f'icon {cid}: src is the https address of the file the icon was copied from')
    source_type={s['id']:s['source_type'] for s in read('sources.json')['sources']}
    holders=read('holders.json')
    gecko=[c['coingecko_id'] for c in chains if c.get('coingecko_id')]
    require(len(gecko)==len(set(gecko)),'Duplicate coingecko_id in chains.json')
    for c in chains:
        cid=c['id']
        require(re.fullmatch(r'[a-z0-9-]+',cid),f'Chain ID must be lowercase letters, digits and hyphens: {cid}')
        require(c['kind'] in {'upgrading','native'} and c['network_status'] in {'mainnet','testnet','devnet'} and c['layer'] in {'L1','L2'},f'Kind, network or layer: {cid}')
        require(type(c['stage']) is int and 0<=c['stage']<=5 and c['stage_label']==STAGE_LABELS[c['stage']],f'Stage and label: {cid}')
        require(c.get('agility') in ('yes','fork','unknown'),f'agility is one of yes, fork, unknown: {cid}')
        require(c.get('agility_note') is None or (c['agility'] != 'unknown' and isinstance(c['agility_note'],dict)),f'agility_note is {{en, zh}} and goes with a stated value: {cid}')
        if c.get('agility_note'): bilingual(c['agility_note'],f'{cid}.agility_note')
        # 0.7.32: ten pages said "not stated" or "needs an upgrade" over a table that let a holder choose
        live=[(r['scheme'],r['params']) for r in c.get('sig_sets') or [] if r['role'] in ('default','selectable')]
        choice=any(r['role']=='selectable' and (r['scheme'],r['params']) not in [(d_['scheme'],d_['params']) for d_ in c['sig_sets'] if d_['role']=='default'] for r in c.get('sig_sets') or [])
        require(not (live and choice) or c.get('agility')=='yes',f'a holder can choose between schemes, so agility is yes: {cid}')
        rows_ = c.get('sig_sets') or []
        if rows_ and all(r.get('role') in ('proposed','scheduled','experimental','testnet','dedicated_testnet') for r in rows_):  # 12-18: nothing live, so the way in is a protocol upgrade, unless a live mechanism is stated
            en_ = ((c.get('agility_note') or {}).get('en') or '')
            require(c.get('agility') == 'fork' or 'abstraction' in en_ or 'is a contract' in en_ or 'with no change to the protocol' in en_,f'agility is fork when every signature row is a proposal, experimental branch or testnet (or the note shows a live mechanism such as account abstraction): {cid}')
        # 12-18: availability is one of six, derived from the stage unless the entry says `avail` (contract wallets only / validators only)
        av=c.get('avail')
        require(av is None or av in ('contract','validators'),f'avail must be contract or validators (the other four follow from the stage): {cid}')
        require(av is None or c['stage']==4,f'avail only on a stage 4 chain: {cid}')
        require(c['network_status']=='mainnet' or c['stage']<=3,f'Stage 4 and 5 need a mainnet: {cid}')
        # 0.7.30: below stage 3 the "Public audit" box says what post-quantum signature code there is; a chain whose own record names code states it
        pc=c.get('pq_code')
        require(pc in (None,'none','unmerged','branch','merged','demo','private','closed','running'),f'pq_code is none, unmerged, branch, merged, demo, private, closed or running: {cid}')
        require(pc is None or c['stage']<3,f'pq_code only below stage 3; from stage 3 record the audit: {cid}')
        named=[m['name'][:70] for m in c['milestones'] if m['type']=='code' and m.get('pq')=='core']+[s['scheme'] for s in c.get('sig_sets') or [] if s.get('role') in ('experimental','testnet','dedicated_testnet','verify')]
        require(c['stage']>2 or pc or not named,f'{cid}: the page would say there is no post-quantum signature code, but its record names some ({named[:2]}); write pq_code')
        for f in ['algo','holder_can_use_today','consensus','stage_basis']:
            bilingual(c[f],f'{cid}.{f}')
        if c.get('note'):
            bilingual(c['note'],f'{cid}.note')
        # 0.7.30: a stage 3 rating names the test network it rests on and what kind it is, on the page, in the share texts and in the daily check
        tn=c.get('test_network')
        require((tn is not None)==(c['stage']==3),f'test_network goes with stage 3, and only there: {cid}')
        if tn:
            bilingual(tn['kind'],f'{cid}.test_network.kind')
            require(all(tn['name'] in c['stage_basis'][l] for l in ('en','zh')),f'{cid}: the stage basis names the test network it rests on ({tn["name"]}), in both languages')
            if tn.get('ended'):  # the day a person confirmed that the network ended (docs/stages.md rule 6): the page says so
                require(re.fullmatch(r'\d{4}-\d{2}-\d{2}',tn['ended']) and 'ended' in c['stage_basis']['en'] and '结束' in c['stage_basis']['zh'],f'{cid}: test_network.ended is a date, and the stage basis says that the network ended')
            held=((read('stage-triggers.json')['chains'].get(cid) or {}).get('holds') or {}).get('network')
            require(held==tn['name'],f'{cid}: the daily check (data/stage-triggers.json holds) reads {held}, the page rests on {tn["name"]}')
        if c.get('algo_label'):  # replaces the stage's algorithm wording on the chain page (12-03, stellar)
            bilingual(c['algo_label'],f'{cid}.algo_label')
        elif c['stage']==3:  # the page writes "On testnet: <every scheme>", so each one must be on a testnet (12-23: TRON's ML-DSA-44 was only built)
            for chip,words in (('fips204',('ml-dsa','dilithium')),('falcon',('falcon','fn-dsa')),('fips205',('slh-dsa','sphincs'))):
                roles={s['role'] for s in c.get('sig_sets') or [] if any(w in s['scheme'].lower() for w in words)}
                require(chip not in c['algo_chips'] or not roles or roles&{'testnet','dedicated_testnet','default','selectable'},f'{cid}: the page would say "On testnet" for {chip}, but its signature table says {sorted(roles)}; write algo_label')
        # an optional link from the stage text to a section of the method page
        if c.get('stage_basis_more'):
            require(re.fullmatch(r'[a-z0-9-]+',c['stage_basis_more'].get('anchor') or ''),f'stage_basis_more.anchor is a lowercase heading id: {cid}')
            bilingual(c['stage_basis_more']['label'],f'{cid}.stage_basis_more.label')
        # 0.7.32: a chain page shows four.watch; `note` was a second text no reader saw, and it grew its own facts (Zano's rollback stood only there)
        if (c.get('four') or {}).get('watch'):
            for w in watch_long(cid,c['four']['watch']): require(False,w)
            require(c.get('note')==c['four']['watch'],f'note is a copy of four.watch, the text the page shows (write it there): {cid}')
        for k,v in (c.get('four') or {}).items():
            require(k in {'today','watch','can','next'},f'Unknown box {k}: {cid}')
            bilingual(v,f'{cid}.four.{k}')
        require(c['algo_chips'] and set(c['algo_chips'])<=set(CHIPS),f'Unknown algorithm label: {cid}')
        # 12-24: the tags (home table, filters, designers page) and the signature table (chain page, /ml-dsa/) are one fact: ten chains had a
        # proposed scheme in the table and the tag "none", so two pages counted 40 and 44 chains for ML-DSA. 'family' covers pre-standard
        # versions, and 'nonstd' already stands for a hash-based scheme of the SLH-DSA family (Ethereum: leanSPHINCS)
        if 'family' not in c['algo_chips']:
            for chip,name,tracks in (('fips204','ML-DSA',('std',)),('fips205','SLH-DSA',('std',)),('falcon','Falcon',('pre3','sel'))):
                named=[s for s in rows_ if (name in s['scheme'] or name=='Falcon' and ('FN-DSA' in s['scheme'] or 'Falcon' in (s.get('params') or ''))) and s['role']!='legacy']
                own=[s for s in named if name in s['scheme'] and s.get('track') in tracks and not s.get('conformance')]
                require((not own or chip in c['algo_chips'] or chip=='fips205' and 'nonstd' in c['algo_chips']) and (named or chip not in c['algo_chips']),f'{cid}: the tag {chip} and the signature table (sig_sets) disagree on {name}')
        ls=c['latest_step']
        require(ls.get('date') is None or DATE_RE.match(ls['date']),f'Latest step date: {cid}')
        bilingual({'en':ls.get('text'),'zh':ls.get('zh')},f'{cid}.latest_step')
        require(ls.get('pq') in ('core','usability'),f'latest_step needs pq core or usability: {cid}')
        ln=ls.get('news') or {}
        if ln:
            require(ln.get('en') and ln.get('zh') and re.search(PQ_EN,ln['en'],re.I) and re.search(PQ_ZH,ln['zh']),f'latest_step news must be bilingual and say quantum-resistant: {cid}')
        else:  # a check or a one-line statement: its own text has to say it
            require(re.search(PQ_EN,ls.get('text') or '',re.I) and re.search(PQ_ZH,ls.get('zh') or ''),f'latest_step without news must itself say post-quantum in both languages: {cid}')
        # A date on the review day is either our own check or a project event that happened that day: say which.
        require(ls.get('date')!=c['last_reviewed'] or isinstance(ls.get('is_check_date'),bool),f'Latest step dated on the review day needs is_check_date true or false: {cid}')
        for i,m in enumerate(c['milestones']):
            w=f'{cid}.milestones[{i}]'
            require(m['type'] in MILESTONE_TYPES and m.get('grade') in {'primary','official'},f'Milestone type or grade: {w}')
            require(m.get('date')!=c['last_reviewed'] or isinstance(m.get('checked'),bool),f'Milestone dated on the review day needs checked true or false: {w}')
            require(m.get('date') is None or DATE_RE.match(m['date']),f'Milestone date: {w}')
            bilingual({'en':m.get('name'),'zh':m.get('zh')},w)
            if m.get('status'):
                bilingual(m['status'],f'{w}.status')
            https(m.get('source_url'),w)
            require(isinstance(m.get('progress',True),bool),f'progress is true or false: {w}')
            require(isinstance(m.get('own',True),bool),f'own is true or false: {w}')
            # 0.7.29: every milestone says how it relates to post-quantum: core (the work itself), usability (decides whether post-quantum features can be used) or none (kept in the data, shown nowhere)
            require(m.get('pq') in PQ_CLASSES,f'milestone needs pq core, usability or none: {w}')
            if m.get('pq') in ('core','usability'):
                nn=m.get('news') or {}
                require(nn.get('en') and nn.get('zh'),f'milestone with pq {m.get("pq")} needs news.en and news.zh: {w}')
                if nn.get('en') and nn.get('zh'):
                    require(re.search(PQ_EN,nn['en'],re.I) is not None,f'news.en must say quantum-resistant or name a scheme: {w}')
                    require(re.search(PQ_ZH,nn['zh'],re.I) is not None,f'news.zh must say 抗量子 or name a scheme: {w}')
            else:
                require(not m.get('news'),f'a milestone with pq none has no news: {w}')
            nws=m.get('news')
            if nws is not None:  # 0.7.17: the plain sentence a share text leads with while the event is fresh
                require(isinstance(nws,dict) and nws.get('en') and nws.get('zh'),f'news has en and zh: {w}')
                require(len(nws['en'])<=170 and len(nws['zh'])<=80,f'news is one or two short sentences: {w}')
                first=re.split(r"['’]",nws['en'].split()[0].rstrip(','))[0]
                require(not first[:1].isupper() or first in NEWS_LOW or first in midcaps() or nws['en'].split()[1][:1].isupper(),f'news.en begins with "{first}", a word never written with a capital inside a sentence: after "On 24 December, " it must be small, so add it to NEWS_LOW here and in scripts/site/say.js: {w}')
                require(re.search(r'(moved up a step|had new code|new proposal|was revised|往前走了一步|有新提案|有新代码|进度有调整)',nws['en']+nws['zh'],re.I) is None,f'news must say what happened, not that something moved: {w}')
                require(m.get('source_url'),f'news needs a source: {w}')
        if c.get('intro') is not None or c.get('intro_sources') is not None:  # 0.7.29: the project introduction of the Basics block
            bilingual(c.get('intro') or {},f'{cid}.intro')
            require(isinstance(c.get('intro_sources'),list) and c['intro_sources'],f'intro needs intro_sources: {cid}')
            for u in c['intro_sources']: https(u,f'{cid}.intro_sources')
        rw=c.get('recent_work')
        if rw is not None:  # 0.7.29: what the team shipped or works on lately; the page shows it for 45 days
            require(DATE_RE.match(rw.get('date') or ''),f'recent_work date: {cid}')
            bilingual({'en':rw.get('en'),'zh':rw.get('zh')},f'{cid}.recent_work')
            require(len((rw.get('en') or '').split())<=18,f'recent_work.en is at most 18 words: {cid}')
            require(rw.get('url'),f'recent_work needs a url: {cid}')
            https(rw.get('url'),f'{cid}.recent_work')
        errs=basis_errors(c)
        require(not errs,'Stage sentence (0.7.3 rule D):\n  '+'\n  '.join(errs))
        errs=basis_cite_errors(c,projects_by_id,{s["id"]:s for s in read("sources.json")["sources"]})
        require(not errs,'Stage sentence source (12-03):\n  '+'\n  '.join(errs))
        errs=basis_parts_errors(c,projects_by_id,{s["id"]:s for s in read("sources.json")["sources"]})
        require(not errs,'Stage sentence parts (0.7.4):\n  '+'\n  '.join(errs))
        errs=timeline_errors(c)
        require(not errs,'Timeline rules (0.7.3 rule B and E):\n  '+'\n  '.join(errs))
        if c['stage']==4 and not c.get('pq_tool'):
            today=(holders.get(cid) or {}).get('today') or {}
            require(not (YES_EN.match(today.get('en') or '') or YES_ZH.match(today.get('zh') or '')),f'data/holders.json {cid}.today opens with "Yes" but chains.json records no official wallet or tool (pq_tool)')
        # The day post-quantum signatures became usable on the current mainnet: genesis for native chains, the
        # upgrade's activation (or first deployment) for the rest. Only stage 4 and 5 chains have one.
        since=c.get('pq_mainnet_since')
        if since is not None:
            w=f'{cid}.pq_mainnet_since'
            require(c['stage']>=4,f'Only stage 4 and 5 chains have a post-quantum mainnet date: {w}')
            require(re.fullmatch(r'\d{4}-\d{2}-\d{2}',since.get('date') or '') and date.fromisoformat(since['date'])<=date.fromisoformat(c['last_reviewed']),f'Date (YYYY-MM-DD, not after last_reviewed): {w}')
            require('launch' not in since or re.fullmatch(r'\d{4}-\d{2}(-\d{2})?',since['launch']) and since['launch'][:7]!=since['date'][:7],f'Launch as the project dates it (YYYY-MM or YYYY-MM-DD), only where it differs from the date: {w}')
            require(since.get('basis') in {'genesis','relaunch','activation','deployment'} and since.get('grade') in {'primary','official'},f'Basis or grade: {w}')
            bilingual(since.get('event'),f'{w}.event')
            https(since.get('source_url'),w)
        for i,u in enumerate(c['unverified']):
            bilingual(u['claim'],f'{cid}.unverified[{i}].claim')
            bilingual(u['reason'],f'{cid}.unverified[{i}].reason')
            https(u['url'],f'{cid}.unverified[{i}]')
        # Every chain cites at least one primary source; a stage of 2 or more rests on one.
        proj=projects_by_id.get(c.get('projects_id'))
        # our own checks (moved out of the timeline in 0.7.3) still count as the evidence they always were
        primary_ms=[m for m in c['milestones']+(c.get('checks') or []) if m['grade']=='primary']
        primary_src=[s for s in (proj or {}).get('sources',[]) if source_type[s] in PRIMARY_TYPES]
        # a closed-without-merge pull request is cited from the repository's own record: a primary source too
        require(primary_ms or primary_src or c.get('closed_unmerged'),f'Needs at least one primary source: {cid}')
        # Stage 3 and up: a post-quantum signature can spend coins on a public testnet or mainnet, shown by
        # a primary testnet/mainnet milestone, or by a listed project on that network with a primary source (code,
        # release, chain data) behind it.
        if c['stage']>=3:
            live={'testnet','mainnet'} if c['stage']==3 else {'mainnet'}
            require(any(m['type'] in live for m in primary_ms) or (proj and proj['network_status'] in live and (primary_src or primary_ms)),
                    f'Stage {c["stage"]} needs primary evidence that post-quantum signatures spend coins on a {"/".join(sorted(live))}: {cid}')
        for where,en,zh in text_pairs(c,cid):
            a,b=numbers(en,True),numbers(zh,False)
            require(a==b,f'English and Chinese differ in numbers at {where}: only English {sorted(a-b)}, only Chinese {sorted(b-a)}')
            bad=banned_words(en)+banned_words(zh)
            require(not bad,f'Banned word {bad} at {where}')
        require(not c.get('projects_id') or c['projects_id'] in project_ids,f'projects_id not in projects.json: {cid}')
        for s in c.get('sources') or []:
            https(s if isinstance(s,str) else s['url'],f'{cid}.sources')
        for s in c.get('extra_sources') or []:
            https(s['url'],f'{cid}.extra_sources')
        # code.repo is a GitHub owner/repo; a repository hosted elsewhere names its host (and the host's software)
        code=c.get('code')
        if code:
            for r in ([code['repo']] if code.get('repo') is not None else [])+list(code.get('also') or []):
                require(isinstance(r,str) and re.fullmatch(r'[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+',r),f'code.repo and code.also are owner/repo (put another host in code.host): {cid}: {r!r}')
            for u in code.get('mirrors') or []:
                https(u,f'{cid}.code.mirrors')
            if 'host' in code:
                require(re.fullmatch(r'[a-z0-9-]+(\.[a-z0-9-]+)+',code['host'] or '') and code['host']!='github.com' and code.get('host_name'),f'code.host is a hostname other than github.com, with code.host_name: {cid}')
        n=c['network']
        # Without block_interval_s a chain gets the 10-minute limit; a slower target must be stated with its source.
        if n.get('block_interval_s') is not None:
            require(type(n['block_interval_s']) in (int,float) and n['block_interval_s']>0 and n.get('block_interval_source'),f'Block interval and its source: {cid}')
        if n.get('probe'):
            pr=n['probe']
            https(pr['url'],f'{cid}.network.probe')
            # the patrol must be able to read it: a known preset, or steps that between them read the height and the time
            if 'preset' in pr:
                require(pr['preset'] in patrol.PRESETS,f'{cid}.network.probe.preset {pr["preset"]!r} is not one of {sorted(patrol.PRESETS)}')
            else:
                steps=pr.get('steps') or []
                require(steps and all(st.get('url') and st.get('method','GET') in ('GET','POST') and isinstance(st.get('extract'),dict) for st in steps),
                        f'{cid}.network.probe needs a preset or steps with url, GET or POST and extract')
                got={k for st in steps for k in st['extract']}
                # height_only: an endpoint with a block count and no block time, read twice by the patrol (see patrol.read_height_only)
                require(({'height'} if pr.get('height_only') is True else {'height','time'})<=got,f'{cid}.network.probe steps must extract height and time (or height alone with height_only true)')
                require(pr.get('time_fmt','s') in patrol.TIME_FMTS and pr.get('height_fmt','int') in ('int','hex'),f'{cid}.network.probe time_fmt or height_fmt')
        else:
            bilingual(n.get('no_probe_reason'),f'{cid}.network.no_probe_reason')
        # 12-31: a chain nothing open can show, looked at by a person: why, and the day to look again (scripts/unread.py lists it after that day)
        if n.get('unread'):
            bilingual({k:n['unread'].get(k) for k in ('en','zh')},f'{cid}.network.unread')
            require(re.fullmatch(r'20\d\d-\d\d-\d\d',n['unread'].get('until') or ''),f'{cid}.network.unread.until: the day to look again')
        if n.get('height_name'):
            bilingual(n['height_name'],f'{cid}.network.height_name')
        if n.get('probe') and n['probe'].get('wait_s') is not None:
            require(n['probe'].get('height_only') is True and n['probe']['wait_s'] in range(120,901),f'{cid}.network.probe.wait_s: 120 to 900 seconds, only with height_only')
        # 12-10: a chain page with no explorer to open says why (no official explorer found, or the official ones are down)
        if not n.get('view_url'):
            vn=n.get('view_none') or {}
            require((vn.get('en') or '').strip() and (vn.get('zh') or '').strip(),f'{cid}.network: no view_url, so view_none {{en, zh}} must say why (e.g. no official block explorer found, checked on a date)')
        elif n.get('view_none'):
            require(False,f'{cid}.network: view_none is only for a chain without view_url')
        # An independent explorer that confirms or overrules the chain's own endpoint before a chain is called stopped.
        if n.get('probe'):  # 12-03: the page links to a page a person can read, never to an API root or JSON
            require('view_url' in n,f'{cid}.network.view_url: name the explorer page a reader can open (or null to show the source name only)')
            if n['view_url'] is not None:
                https(n['view_url'],f'{cid}.network.view_url')
        if n.get('check'):
            require(n.get('probe'),f'An independent check needs a probe to check: {cid}')
            require('view_url' in n['check'],f'{cid}.network.check.view_url: the readable page of the independent explorer (or null)')
            https(n['check']['url'],f'{cid}.network.check')
        require(n.get('source_kind') in (None,'project','community'),f'network.source_kind is project or community: {cid}')
        # Researched dimensions: how existing coins move (stage 2 and up), whether the post-quantum code is audited
        # (stage 3 and up), and coins behind exposed public keys (published research only). Each carries its source.
        for key,values,min_stage in (('migration',{'native','available','testnet','planned','none','unknown'},2),
                                     ('audit',{'audited','partial','none_found','unknown'},3)):
            x=c.get(key)
            if c['stage']>=min_stage and key=='migration':
                require(x,f'Stage {c["stage"]} needs a migration entry: {cid}')
            if x:
                require(c['stage']>=min_stage,f'{key} is recorded only from stage {min_stage}: {cid}')
                require(x.get('value') in values,f'{key}.value is one of {sorted(values)}: {cid}')
                bilingual(x,f'{cid}.{key}')
                if key=='migration' and x['value']=='native':  # the page's short answer is read from these words (build_site.py, MOVE_PART)
                    require(re.search(r'no classical-(?:key|only) .*coins|no classical-only coins|(?:ha(?:ve|s) to be|must be|until they are) moved|(?:was not|could not be) checked',x['en']),f'a native chain says there are "no classical-key coins to move", which coins "have to be moved", or that its start "was not checked": {cid}')
                require(x.get('grade') in ('primary','official'),f'{key}.grade is primary or official: {cid}')
                if x['value']!='unknown' or x.get('source_url'):
                    https(x.get('source_url'),f'{cid}.{key}.source_url')
                if x.get('date'):
                    date.fromisoformat(x['date'])
        # a neutral note on premines, treasuries or developer shares, shown as background on the chain page
        sp=c.get('supply')
        if sp:
            bilingual(sp,f'{cid}.supply')
            https(sp.get('source_url'),f'{cid}.supply')
            require(sp.get('grade') in ('primary','official'),f'supply.grade is primary or official: {cid}')
        if c.get('algo_note'):
            bilingual(c['algo_note'],f'{cid}.algo_note')
        e=c.get('exposure')
        if e:
            bilingual(e,f'{cid}.exposure')
            require(e.get('figure') and e.get('publisher'),f'exposure names its figure and publisher: {cid}')
            require(e.get('figure_zh') and CJK.search(e['figure_zh']),f'exposure figure has a Chinese version (figure_zh): {cid}')
            https(e.get('source_url'),f'{cid}.exposure.source_url')
            date.fromisoformat(e['date'])
        for w in c.get('watch',[]):
            require(w['type'] in {'pr','issue','file'} and w['label'] and w['repo'],f'Watch entry: {cid}')
        date.fromisoformat(c['last_reviewed'])
        # Chinese name only where one is in common use; search aliases, and full pinyin and initials of Chinese names
        require(c.get('zh_name') is None or (isinstance(c['zh_name'],str) and re.search(r'[\u4e00-\u9fff]',c['zh_name'])),f'zh_name is null or a Chinese name: {cid}')
        for f in ('aliases','pinyin'):
            require(isinstance(c.get(f,[]),list) and all(isinstance(a,str) and a.strip()==a and a for a in c.get(f,[])),f'{f} is a list of trimmed strings: {cid}')
        require(all(re.fullmatch(r'[a-z]+',x) for x in c.get('pinyin',[])),f'pinyin holds lowercase letters only: {cid}')
        # a Chinese name is found by its full pinyin (gougoubi) and by its initials (ggb): the initials are one letter per
        # character (Latin letters in the name kept as they are), and the full form spells them in the same order
        if c.get('zh_name'):
            zn=c['zh_name']; latin=re.sub(r'[^a-z]','',zn.lower()); n=len(re.findall(r'[\u4e00-\u9fff]',zn))+len(latin)
            py=c.get('pinyin',[])
            ini=[x for x in py if len(x)==n]
            def spells(f,i):
                it=iter(f); return f[0]==i[0] and all(ch in it for ch in i)
            require(ini and any(len(f)>n and spells(f,i) for f in py for i in ini),
                    f'pinyin of {zn} needs both the full pinyin and the initials (e.g. gougoubi and ggb): {cid}')
        # What people with a public identity say on X about the chain's quantum plans: claims, never part of the stage.
        for i,t in enumerate(c.get('x_talk') or []):
            w=f'{cid}.x_talk[{i}]'
            require(DATE_RE.match(t.get('date') or '') and DATE_RE.match(t.get('checked') or '') and t['date']<=t['checked'],f'date and checked (YYYY-MM-DD, date not after checked): {w}')
            require(isinstance(t.get('who'),str) and t['who'].strip(),f'who names a public identity: {w}')
            bilingual(t.get('relation'),f'{w}.relation')
            require(t.get('type') in X_TYPES,f'type is one of {sorted(X_TYPES)}: {w}')
            bilingual(t.get('summary'),f'{w}.summary')
            # only posts about quantum or post-quantum work: a project's ordinary updates (releases, forks, wallet listings,
            # audit dates) are left out, on post-quantum native chains too. Both summaries must say what the quantum content is.
            require(X_QUANTUM_EN.search((t.get('summary') or {}).get('en') or '') and X_QUANTUM_ZH.search((t.get('summary') or {}).get('zh') or ''),
                    f'summary names the quantum or post-quantum content in English and Chinese (ordinary project updates are not listed): {w}')
            require(X_POST.fullmatch(t.get('url') or ''),f'url is an x.com post: {w}')
            require('role' not in t or t['role'] in X_ROLES,f'role, when given, is one of {sorted(X_ROLES)}: {w}')
        talk=c.get('x_talk') or []
        require(len({t['url'] for t in talk})==len(talk),f'each X post is listed once: {cid}')
        require([t['date'] for t in talk]==sorted((t['date'] for t in talk),reverse=True),f'x_talk is newest first: {cid}')
        for w in account_gaps(cid,talk,X_ACCOUNTS): require(False,w)
        # how many ordinary users asked is an estimate that cannot be checked, and its links would name them: kept off the data
        require('x_asks' not in c,f'x_asks is not published: {cid}')
        # a chain with no company, foundation or publicly known developer. 0.7.64: its posts are taken by the same rule as every other chain's (until then
        # it could list none, and one chain was the only one marked)
        require(c.get('no_team',False) in (True,False),f'no_team is true or false: {cid}')
        if c.get('no_team'):
            bilingual(c.get('no_team_note'),f'{cid}.no_team_note')
        else:
            require('no_team_note' not in c,f'no_team_note goes with no_team: {cid}')
        require('x_community_7d' not in c and 'x_community_7d_window' not in c,f'posts on X are counted in data/attention/x_community.json, the same way for every chain: {cid}')
        for k,lab in (c.get('scheme_label') or {}).items():
            require(k in ('mldsa','falcon','slhdsa','xmss','wots','rainbow','uov','sqisign','other'),f'scheme_label key is a scheme (mldsa, falcon, slhdsa, xmss, wots, rainbow, uov, sqisign, other): {cid}')
            bilingual(lab,f'{cid}.scheme_label.{k}')
        for e in SB.rule_errors(c,bool((read('holders.json').get(cid) or {}).get('classic'))): require(False,e)  # required, wallet default or optional (0.7.56)
        sets=c.get('sig_sets')  # one row per signature configuration the chain accepts (0.7.19)
        if sets is not None:
            require(isinstance(sets,list),f'sig_sets is a list (empty = no verifiable implementation found): {cid}')
            require({r.get('family') for r in sets}!={'own'},f"sig_sets: a design of the project's own stands beside the family it is built on (or notsig), so the family table can place it: {cid}")
            for i,r in enumerate(sets or []):
                w=f'{cid}.sig_sets[{i}]'
                require(set(r)<= {'scheme','zh_name','family','params','param_std','track','role','since','since_date','since_tag','since_source','contracts_on','accepted_in','signed_by','combo','param_tag','basis','break','source','note','track_text','conformance','level','level_by','attack'} and {'scheme','family','params','param_std','track','role','since','source'}<=set(r),f'sig_sets row keys: {w}')
                require(str(r.get('scheme') or '').strip() and str(r.get('params') or '').isascii() and r.get('params'),f'sig_sets scheme and ASCII params: {w}')
                require(r.get('family') in ('lattice','hash','multivariate','code','isogeny','mpcith','symmetric','own','notsig'),f'sig_sets family is a NIST family, or notsig (a proof construction that is not a signature scheme): {w}')
                require(type(r.get('param_std')) is bool,f'sig_sets param_std is true or false: {w}')
                # 0.7.45: the strength level of the set, and who states it; null = no one does
                require(r.get('level') is None or (type(r['level']) is int and 1<=r['level']<=5),f'sig_sets level is a whole number from 1 to 5, or null: {w}')
                require(r.get('level_by') in ((None,) if r.get('level') is None else ('standard','project')),f'sig_sets level_by is standard or project, and stands only beside a level: {w}')
                std=nist_level(r['params'])  # 0.7.60: Zano's and Hyperliquid's 128s sets stood at category 3 on the live pages
                require(r.get('level_by')!='standard' or std is None or std==r['level'],f"sig_sets level is the standard's own for {r['params']}: {std}, not {r['level']}: {w}")
                # 0.7.27: conformance = why a set named ML-DSA is not shown to be FIPS 204 ML-DSA itself (its source never says so, or no conformance test); such a set never counts as ML-DSA on mainnet
                require(r.get('conformance') is None or (isinstance(r['conformance'],dict) and str(r['conformance'].get('en') or '').strip() and str(r['conformance'].get('zh') or '').strip()),f'sig_sets conformance is {{en, zh}}: {w}')
                require(r.get('track') in ('std','sel','hash','round3','dropped','var','custom','pre2','pre3'),f'sig_sets track is a status: {w}')
                require(r.get('basis') in (None,'FIPS 204','FIPS 205','SP 800-208'),f'sig_sets basis is the NIST standard the parameters depart from: {w}'); require(r.get('param_tag') in (None,'pre','r2'),f'sig_sets param_tag is pre (pre-standard version) or r2 (NIST round 2 parameter set): {w}')
                sc=r.get('scheme') or ''
                # the track names the exact version: the old Dilithium, SPHINCS+ and Falcon are pre-standard, only ML-DSA and SLH-DSA are FIPS 204 and 205
                for old,new in (('Dilithium','ML-DSA'),('SPHINCS+','SLH-DSA'),('Falcon','FN-DSA')):
                    if old in sc and new not in sc: require(r.get('track') in ('pre2','pre3') and r.get('param_tag')=='pre',f'{old} is a pre-standard version (track pre2 or pre3, param_tag pre), not {new}: {w}')
                if r.get('track')=='std': require('ML-DSA' in sc or 'SLH-DSA' in sc,f'track std (FIPS 204 or 205) needs ML-DSA or SLH-DSA in the scheme: {w}')
                if r.get('track') in ('pre2','pre3'): require(r.get('param_tag')=='pre' and r.get('param_std') is False,f'a pre-standard track carries param_tag pre: {w}')
                require(r.get('role') in ('default','selectable','legacy','testnet','proposed','experimental','validators','verify',*SGL.DISPLAY_ROLES),f'sig_sets role: {w}')
                require('accepted_in' not in r or r.get('role')=='legacy' and r['accepted_in']=='code',f'sig_sets accepted_in is code, and only on an old set: {w}')
                require('contracts_on' not in r or r.get('role')=='testnet' and re.fullmatch(r'[A-Z][\w-]*',str(r['contracts_on'])) and r['contracts_on'] in r['since']['en'],f'sig_sets contracts_on is the name of the testnet where contracts alone can check it (role testnet; the name stands in since too): {w}')
                bilingual(r['since'],f'{w}.since'); https(r['source'],f'{w}.source')
                if 'since_source' in r: https(r['since_source'],f'{w}.since_source'); require(r['since_source']!=r['source'],f'sig_sets since_source is the page that proves the day, when source does not: {w}')
                require(r.get('since_tag') in (None,'genesis','fork'),f'sig_sets since_tag is genesis or fork: {w}')
                require(r.get('since_date') is None or re.fullmatch(r'\d{4}-\d{2}-\d{2}',str(r['since_date'])),f'sig_sets since_date is a day: {w}')
                for e in SB.errors(r,w): require(False,e)  # how many signatures one payment needs (scripts/signed_by.py)
                require(r.get('zh_name') is None or (isinstance(r['zh_name'],str) and r['zh_name'].strip()),f'sig_sets zh_name is a short Chinese nickname: {w}')
                if r.get('note') is not None: bilingual(r['note'],f'{w}.note')
                if r.get('track_text') is not None:
                    bilingual(r['track_text'],f'{w}.track_text'); require('或' not in r['track_text']['zh'] and ' or ' not in r['track_text']['en'],f'sig_sets track_text names one exact status, no either-or: {w}')
                # 0.7.45: neither "none found" nor "publicly broken": nobody looked yet (unchecked), or an attack is published that breaks nothing in practice (weakened)
                k=r.get('attack')
                if k is not None:
                    require(r.get('break') is None and k.get('state') in ('unchecked','weakened') and set(k)<=({'state'} if k.get('state')=='unchecked' else {'state','date','url','url2','note'}),f'sig_sets attack is {{state: unchecked}} or {{state: weakened, date, url, url2, note}}, and never beside break: {w}')
                    if k['state']=='weakened':
                        require(re.fullmatch(r'\d{4}-\d{2}-\d{2}',str(k.get('date'))),f'sig_sets attack date: {w}'); https(k.get('url'),f'{w}.attack.url'); bilingual(k.get('note'),f'{w}.attack.note')
                        if k.get('url2') is not None: https(k['url2'],f'{w}.attack.url2')
                b=r.get('break')
                if b is not None:
                    require(re.fullmatch(r'\d{4}-\d{2}-\d{2}',str(b.get('date'))),f'sig_sets break date: {w}')
                    https(b.get('url'),f'{w}.break.url'); require(b.get('url2') is None or str(b['url2']).startswith('https://'),f'break url2 is a link: {w}'); bilingual(b.get('note'),f'{w}.break.note')
        for k,lab in (c.get('flag_label') or {}).items():
            require(k in ('custom','var','noaudit','projdata','broken'),f'flag_label key is an evidence flag (custom, var, noaudit, projdata, broken): {cid}')
            bilingual(lab,f'{cid}.flag_label.{k}')
        if c.get('status_note') is not None:
            bilingual(c['status_note'],f'{cid}.status_note')
        if c.get('avail_note') is not None:  # a deployment the project reports and we have not confirmed: the page may not say "none yet"
            bilingual(c['avail_note'],f'{cid}.avail_note')
            require(c.get('algo_label') is not None and c['stage']<4,f'avail_note goes with an algo_label, below stage 4: {cid}')
        if (c.get('exposure') or {}).get('explain') is not None:
            bilingual(c['exposure']['explain'],f'{cid}.exposure.explain')
    # each X post is listed under the UTC day it was made, read from its status ID (never from x.com)
    bad=x_date_errors(chains)
    require(not bad,'X post date differs from the UTC date in its status ID:\n'+'\n'.join(f'  {cid}: {url} stored {stored}, status ID says {derived}' for cid,url,stored,derived in bad))
    # milestones citing a GitHub release or a line of code: the offline part of scripts/release_dates.py (the patrol
    # compares the dates with GitHub and the parameter lines with the mainnet class every day)
    from release_dates import offline_problems
    bad=offline_problems(chains)
    require(not bad,'Milestone sources:\n'+'\n'.join('  '+x for x in bad))
    # an alias or pinyin must not point at two chains
    owner={}
    for c in chains:
        for a in [c['name'],c.get('zh_name')]+c.get('aliases',[])+c.get('pinyin',[]):
            if not a:
                continue
            k=re.sub(r'[\s\-_.]','',a.lower())
            require(owner.setdefault(k,c['id'])==c['id'],f'Search alias "{a}" names both {owner[k]} and {c["id"]}')
    reasons=data['not_listed_reasons']
    for k,v in reasons.items():
        bilingual(v,f'not_listed_reasons.{k}')
    left=[x['coingecko_id'] for x in data['not_listed']]
    require(len(left)==len(set(left)) and not set(left)&set(gecko),'not_listed must not repeat or overlap tracked chains')
    for x in data['not_listed']:
        # a coin named in Chinese also carries how English pages write it
        require(not CJK_RE.search(x['name']) or (x.get('name_en') and not CJK_RE.search(x['name_en'])),f"not_listed.{x['coingecko_id']}: a name in Chinese needs name_en (an English page shows no ticker written in Chinese)")
        require(x['reason'] in reasons,f"Unknown reason for {x['coingecko_id']}")
        if x.get('note'):
            bilingual(x['note'],f"not_listed.{x['coingecko_id']}.note")
    # the market-cap cut-off is one constant (TOP_N in scripts/rank.py): the list must be that long, and every coin in it
    # is either tracked or left out with a reason
    market=json.loads((ROOT/'data/market_cap.json').read_text(encoding='utf-8'))
    require(market.get('top')==TOP_N and len(market['coins'])==TOP_N,f'data/market_cap.json must list the top {TOP_N} (TOP_N in scripts/rank.py); run scripts/rank.py')
    have=read('chains.json').get('market_cap',{}).get('queried_at_utc')
    require(have==market['queried_at_utc'],f"chains.json market_cap.queried_at_utc {have} is not the date of data/market_cap.json ({market['queried_at_utc']}); run python3 scripts/rank.py --sync")
    # a coin new to the top N may wait PENDING_DAYS for a person to classify it (rank.py records the day in "pending")
    loose=[x for x in market['coins'] if x['id'] not in set(gecko)|set(left)]
    late=[f"#{x['rank']} {x['id']}" for x in overdue(market,loose,datetime.now(timezone.utc).strftime('%Y-%m-%d'))]
    require(not late,f'top-{TOP_N} coins neither tracked nor in not_listed for more than {PENDING_DAYS} days: {", ".join(late)}')
    net_path=ROOT/'data/network.json'
    if net_path.exists():
        net=json.loads(net_path.read_text(encoding='utf-8'))
        require(set(net['chains'])=={c['id'] for c in chains},'data/network.json must have one entry per chain; run scripts/patrol.py')
        early=[i for i,n in net['chains'].items() if (n.get('block') or {}).get('queried_at_utc','9')<net['checked_at_utc']]
        require(not early,f'data/network.json: checked_at_utc is later than the check of {len(early)} chains ({", ".join(early[:3])}); a partial patrol run must keep the last full run\'s time')
    print(f'OK: {len(chains)} chains in chains.json, {len(left)} top-{TOP_N} coins left out with reasons')

# /notes/ was withdrawn in 0.7.3. Its four old addresses stay only as redirect pages (noindex, a meta refresh, a canonical link
# to the edge case that replaced them, not in the sitemap); no note data and no other page may come back under /notes/.
NOTES_REDIRECT_PAGES={'notes/','notes/lattice-papers-2026-11-30/','zh/notes/','zh/notes/lattice-papers-2026-11-30/'}

def issuance_errors(te):
    """12-10: a note that says all coins were created at genesis or launch cannot sit under a category that issues new
    coins (THORChain read "Capped, issued over time" on its page while its note said all supply was created at genesis)."""
    out=[]
    for cid,c in te['chains'].items():
        d=c.get('issuance_detail') or ''
        if re.search(r'\b(all|entire|full|whole) (the )?(supply|coins|tokens) (was|were) (created|minted) at (genesis|launch)',d,re.I) and c.get('issuance') in ('capped-emission','inflationary'):
            out.append(f"{cid}: issuance {c['issuance']!r}, but the note says all supply was created at genesis or launch (use fixed-supply, or other with the reason)")
    return out


CAP_SAID=re.compile(r'\b(?:capped at|hard cap of|maximum supply (?:of|is)|max supply (?:of|is)|(?:supply )?cap of)\s+[\d.,]*\d|[\d.,]*\d(?: (?:thousand|million|billion|trillion))? (?:ceiling|maximum|limit|cap)\b|\d% of the (?:maximum supply|ceiling|limit|cap)\b',re.I)

GENESIS_ROW=re.compile(r'\bgenesis block\b|\bblock [01] is dated\b',re.I)


def same_fact_errors(chains,te):
    """12-24: one page, one fact, one answer. Qbit's introduction said "capped at 210 million" while its Basics said the
    maximum supply was not verified; Minima's page said no date was on record while a correction on it named one."""
    out=[]
    for c in chains:
        e=te['chains'].get(c['id']) or {}
        said=[c.get('intro') or {},c.get('note') or {},*((c.get('four') or {}).values()),{'en':e.get('issuance_detail') or ''}]
        hit=next((m[0] for x in said for m in [CAP_SAID.search(x.get('en') or '')] if m),None)
        if hit and not isinstance(e.get('supply_cap'),(int,float)):
            out.append(f"{c['id']}: the text says {hit!r}, but data/token-economics.json has supply_cap {e.get('supply_cap')!r}")
        for x in said:
            for t in (x.get('en') or '',x.get('zh') or ''):
                parts=[p for p in re.split(r'(?<=[.。])\s*',t) if len(p)>12]
                twice=next((p for p in parts if parts.count(p)>1),None)
                if twice: out.append(f"{c['id']}: the same sentence stands twice in one text: {twice[:80]!r}")
        # 0.7.38: also a genesis block (Quantaureum, built on Dilithium, stood under the chart of /milestones/ as "no sourced date" while its own timeline had the block)
        day=next((m['date'] for m in c.get('milestones') or [] if m['type']=='mainnet' and (m.get('pq')=='usability' or GENESIS_ROW.search(m.get('name') or '')) and m.get('date')),None)
        if c['stage']>=4 and day and not c.get('pq_mainnet_since'):
            out.append(f"{c['id']}: a mainnet milestone is dated {day}, but pq_mainnet_since is missing, so the page says no date is on record")
    return out


def consensus_errors(chains,econ):
    """N (0.7.3): a chain's consensus as shown starts with the standard name of its category in data/token-economics.json,
    optionally followed by " · " and an engine name (Proof of Stake (PoS) · CometBFT)."""
    out=[]; voc=econ['vocab']['consensus']; cat={k:v['consensus'] for k,v in econ['chains'].items()}
    for c in chains:
        k=cat.get(c['id'])
        if k is None:
            out.append(f"{c['id']}: no consensus category in data/token-economics.json"); continue
        for l in ('en','zh'):
            lab=voc[k][l]; v=(c.get('consensus') or {}).get(l,'')
            if not (v==lab or v.startswith(lab+' · ') or v.startswith(lab+'· ')):
                out.append(f"{c['id']}: consensus {l} {v!r} does not start with its category {lab!r} ({k})")
    return out


def x_community_errors(root=None):
    """data/attention/x_community.json: dates sorted and unique, counts whole numbers from 0, and a date already published never changes (compared with git HEAD)."""
    import subprocess
    root=root or ROOT
    f=root/'data/attention/x_community.json'
    if not f.exists(): return []
    doc=json.loads(f.read_text()); out=[]
    ids={c['id'] for c in read('chains.json')['chains']}
    for cid,c in doc.get('chains',{}).items():
        if cid not in ids: out.append(f'x_community: {cid} is not a chain on the site')
        for k in ('days','quantum_days'):
            ds=[x.get('date') for x in c.get(k,[])]
            if not all(isinstance(d,str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}',d) for d in ds) or ds!=sorted(set(ds)): out.append(f'x_community: {cid}.{k} dates are ISO, sorted and unique')
            if not all(type(x.get('count')) is int and x['count']>=0 for x in c.get(k,[])): out.append(f'x_community: {cid}.{k} counts are whole numbers from 0')
    import xcount
    gone=[cid for cid in doc.get('chains',{}) if not xcount.of_chain(doc,cid)]
    if len(gone)>max(3,0.1*len(doc.get('chains',{}))): out.append(f'x_community: {len(gone)} of {len(doc["chains"])} chains on file would show no weekly number on their page (0.7.36: 97 did): {", ".join(gone[:6])}')
    try:
        old=json.loads(subprocess.run(['git','show','HEAD:data/attention/x_community.json'],cwd=root,capture_output=True,text=True,check=True).stdout)
    except Exception:
        return out
    for cid,c in old.get('chains',{}).items():
        for k,qk in (('days','query'),('quantum_days','quantum_query')):
            if doc.get('chains',{}).get(cid,{}).get(qk)!=c.get(qk): continue  # the query changed (the old series is kept under superseded): a new series
            new={x['date']:x['count'] for x in doc.get('chains',{}).get(cid,{}).get(k,[])}
            for x in c.get(k,[]):
                if new.get(x['date'])!=x['count']: out.append(f'x_community: {cid}.{k} {x["date"]} was {x["count"]} and may not change or disappear')
    return out


def corrections_errors(chains,root=ROOT):
    """A chain's newest "Now <date>" row (in the newest corrections issue that has one for it) must match the chain's latest
    milestone, so a later data change cannot leave it stale. An older issue's row is the record of that release (0.7.4,
    12-09: a new timeline row makes the newer issue carry the chain's "Now" row; the older one is not rewritten)."""
    out=[]; latest={c['id']:(c.get('latest_step') or {}).get('date') for c in chains}; now={}
    # oldest to newest by the issue's date, then the plain file, then -b, -c ... (a plain name sorted after its -b file: '.json' follows '-b')
    for f in sorted((root/'data'/'changes').glob('*.json'),key=lambda f:(f.stem[:10],f.stem[10:])):
        c=json.loads(f.read_text())
        if c.get('kind')!='corrections': continue
        for g in c.get('chains',[]):
            for x in g.get('items',[]):
                m=re.fullmatch(r'现为 (\S+)。',x.get('zh','')) if x.get('field')=='latest' else None
                if m:
                    now[g['chain']]=(f.name,m.group(1))
                elif x.get('field')=='latest':
                    now.pop(g['chain'],None)  # a newer row says that the newest item has no date (12-24: a roadmap page without one)
    for cid,(name,d) in sorted(now.items()):
        if d!=latest.get(cid):
            out.append(f"{name}: {cid} says the latest milestone is now {d}; data/chains.json has {latest.get(cid)} (add a newer corrections row)")
    return out


# 0.7.4 (12-09): Cardano moved to stage 2 while its "next step", its holder signal and the edge-cases heading still said
# "would mean stage 2" and "-> stage 1". A stage change must carry the text that names a stage with it.
NEXT_STAGE=re.compile(r'(?:would mean|means|to reach|reaches) stage (\d)|即到阶段 ?(\d)|才(?:能)?(?:升到|到)阶段 ?(\d)|升到阶段 ?(\d)')
HEAD_STAGE=re.compile(r'(?:→|->)\s*(?:stage|阶段) ?(\d)')
REL_TIME_ZH=re.compile(r'下周[一二三四五六日]?|今天|明天|昨天|本周|上周|下个月|上个月')
# English "today" stays: in this data it means "currently" (as of the check date shown with it), the twin of 目前
REL_TIME_EN=re.compile(r'\b(tomorrow|yesterday|tonight|next (week|month|Monday|Tuesday|Wednesday|Thursday|Friday)|this week|last week|this month)\b',re.I)
def review_data_errors(chains,history,texts=()):
    """The data locks of the 12-10 bilingual review (双语审稿 §4), each red on the 0.7.4 data and green after:
    no relative time words in data text (a page is read on other days); an X summary that claims first or only
    (首个/唯一) reports who says so (称/says/claims). restage_errors holds the other two."""
    out=[]
    def strings(o,path):
        if isinstance(o,str): yield path,o
        elif isinstance(o,dict):
            for k,v in o.items():
                if k not in ('url','source_url','id','coingecko_id','pinyin','date'): yield from strings(v,f'{path}.{k}')
        elif isinstance(o,list):
            for i,v in enumerate(o): yield from strings(v,f'{path}[{i}]')
    for where,obj in [('chains.json',chains),*texts]:
        for path,t in strings(obj,where):
            m=REL_TIME_ZH.search(t) or REL_TIME_EN.search(t)
            if m: out.append(f'{path}: relative time word "{m.group(0)}" in data text (write the date)')
    for c in chains:
        cid=c['id']
        for x in c.get('x_talk') or []:
            sm=x.get('summary') or {}
            # a claim to be first or only (首个、唯一、第一个…; not 第一天 or 第一作者) names who makes it
            if re.search(r'首个|首家|唯一|第一个|第一家|第一条|第一笔|全球首',sm.get('zh') or '') and not re.search(r'称|表示|宣称|说|宣布|介绍',sm['zh']):
                out.append(f'{cid}.x_talk {x.get("date")}: 「第一/首个/唯一」 without 称 (who says so): {sm["zh"][:60]}')
            if re.search(r"\b(the|its|world's) (first|only)\b|\bfirst[- ]ever\b",sm.get('en') or '',re.I) and not re.search(r'\b(say|says|said|claims?|claimed|calls|calling|called|according to|bills|billed)\b',sm['en'],re.I):
                out.append(f'{cid}.x_talk {x.get("date")}: "first/only" without says/claims: {sm["en"][:70]}')
    return out

def holder_stage_errors(chains,holders):
    """The "For holders" sentences (data/holders.json) are written for one stage, recorded beside them as `stage`: when a chain's
    stage moves, the sentences are read again and the number is raised by hand (12-17: Aptos, Zcash and TON had moved and
    their sentences still described the stage before)."""
    return [f"data/holders.json {c['id']}: written for stage {holders[c['id']].get('stage')}, the chain is now stage {c['stage']} (re-read the three sentences, then set stage)"
            for c in chains if c['id'] in holders and holders[c['id']].get('stage')!=c['stage']]


def chain_step_errors(history):
    """0.7.60: every change says whether a step of the chain or its project stands behind it (`chain_step`: true; the step has a day of its
    own, which can be long before) or only our rating changed (false).
    Asked for on each one, never assumed: a change left without it would be counted, shown and shared as news of the chain."""
    return [f"{cid} {x['date']}: chain_step must be true (a step of the chain stands behind it, whatever its day) or false (only the rating changed)"
            for cid,ch in (history.get('changes') or {}).items() for x in ch if not isinstance(x.get('chain_step'),bool)]


def restage_errors(chains,history):
    """Two more §4 data locks (on since the data fix for pearl, cronos and pi-network, #44):
    a stage-0 chain's "nothing found" line is the dated template, and a chain's newest check is not older than its last
    stage change (the root cause of 双语审稿 #4: a stage moved and the chain's other fields did not)."""
    out=[]
    last={cid:max(x['date'] for x in ch) for cid,ch in (history.get('changes') or {}).items() if ch}
    for c in chains:
        cid=c['id']
        ls=c.get('latest_step') or {}
        # a line saying nothing was found is the one dated template (and 未见 is retired)
        none_found=re.search(r'未找到|未见|没有找到',ls.get('zh') or '') or re.search(r'\bno (public|official)\b|\bnothing\b',ls.get('text') or '',re.I)
        if c.get('stage')==0 and none_found:
            if not re.match(r'截至 \d{4}-\d{2}-\d{2} 未找到公开的抗量子工作',ls.get('zh') or '') or not re.match(r'As of \d{4}-\d{2}-\d{2}, no public post-quantum work found',ls.get('text') or ''):
                out.append(f'{cid}: a stage-0 latest step is the dated "As of …, no public post-quantum work found" / 「截至 … 未找到公开的抗量子工作」 line')
        if c.get('checks') and cid in last:
            newest=max(x['date'] for x in c['checks'] if x.get('date'))
            if newest<last[cid]:
                out.append(f'{cid}: newest check {newest} is older than the last stage change {last[cid]} (re-check the other fields)')
        # 0.7.30: the updates page dates a stage change by the timeline row with the same source; a raise without one showed the day we rated it
        for h in (history.get('changes') or {}).get(cid) or []:
            if h['date']>='2026-12-23' and h.get('from') is not None and h['to']>h['from'] and h.get('source_url') not in {m.get('source_url') for m in c.get('milestones') or []}:
                out.append(f"{cid}: the stage change of {h['date']} cites {h.get('source_url')}, which no timeline row has: the updates page cannot say when it happened")
    return out

# 0.7.45: a chain page's signature sentence is put together from the table (scripts/sigline.py): red when the table has a scheme the
# sentence lacks, or it speaks of every payment. An official call (`calls`) carries its day, who made it, both languages and its source.
CALL_KEYS={'date','by','en','zh','due','url'}
def holder_facts_errors(chains,holders,last=None):
    out=[]
    for c in chains:
        h=holders.get(c['id']) or {}
        out+=[f'signature sentence, {x}' for x in SGL.errors(c,h,lambda d,l:d)]
        for n,x in enumerate(h.get('calls') or []):
            at=f"{c['id']}.calls[{n}]"
            if set(x)-CALL_KEYS or not {'date','by','en','zh','url'}<=set(x):
                out.append(f"{at}: needs date, by, en, zh and url (due where the call names a day), nothing else"); continue
            for k in ('date','due'):
                if k in x and not re.fullmatch(r'20\d\d-\d\d-\d\d',x[k]):
                    out.append(f'{at}.{k}: a full day, YYYY-MM-DD: {x[k]}')
            if last and x['date']>last:
                out.append(f"{at}.date: later than the data: {x['date']}")
            if not x['url'].startswith('https://') or not all((x['by'].get(l) or '').strip() and x[l].strip() for l in ('en','zh')):
                out.append(f'{at}: who made the call and the sentence in both languages, and an https source')
            if not x['en'].endswith('.') or not x['zh'].endswith('。'):
                out.append(f'{at}: whole sentences')
    return out


# 0.7.30: the classical signature a chain uses now (`signs`), the plan's timing (`when`) and the line on where a holder stands (`answer`) are
# the chain's own data/holders.json lines. Each names only schemes and years that the chain's own record already has, so nothing new enters here.
ANSWER_MAX={'en':115,'zh':46}
SCHEMES=re.compile(r'ML-DSA(?:-\d+)?|SLH-DSA|ML-KEM|FN-DSA|Falcon(?:-\d+)?|SPHINCS\+|XMSS|WOTS\+|Dilithium\d?|HAWK|UOV|Rainbow|Lamport|Winternitz|ECDSA|Schnorr|[Ee]d25519|[Ss]r25519|secp256k1|BLS')
OPENS_YES=re.compile(r'(?i)^(?:yes|no|partly|not yet)\b|^(?:能|不能|还不能|部分能)[，。：]')
def answer_errors(chains,holders):
    out=[]
    for c in chains:
        cid,h=c['id'],holders.get(c['id']) or {}
        own=json.dumps(c,ensure_ascii=False)+json.dumps({k:v for k,v in h.items() if k not in ('answer','signs','when')},ensure_ascii=False)
        for k in ('answer','signs','when'):
            x=h.get(k)
            if x is None:
                if k=='answer':
                    out.append(f'{cid}.answer: missing: one sentence on where a holder stands today')
                if k=='signs':  # 0.7.30: found in the node code or official documentation for every chain, with its source
                    out.append(f'{cid}.signs: missing: the signature ordinary accounts use today, from the node code or official documentation')
                continue
            for lang in ('en','zh'):
                t=(x.get(lang) or '').strip()
                if not t:
                    out.append(f'{cid}.{k}.{lang}: empty'); continue
                if len(t)>ANSWER_MAX[lang]:
                    out.append(f'{cid}.{k}.{lang}: {len(t)} characters, at most {ANSWER_MAX[lang]}: {t}')
                if k=='answer' and (OPENS_YES.search(t) or not t.endswith('。' if lang=='zh' else '.')):
                    out.append(f'{cid}.answer.{lang}: give the reason as a sentence, without the word that comes before it: {t}')
                if k=='answer' and c['stage']==4 and lang=='en' and not ANS.limited(x):  # a vague line says nothing
                    out.append(f'{cid}.answer: at stage 4 it names the limit in both languages: the wallet, the command line, developer tools only, or none confirmed: {t}')
                new=sorted({s for s in SCHEMES.findall(t) if s.lower() not in own.lower()}|{y for y in re.findall(r'20\d\d',t) if y not in own})
                if new:
                    out.append(f"{cid}.{k}.{lang}: names {', '.join(new)}, which the chain's own record does not: add the sourced fact there first")
    return out


# 0.7.31: the questions a holder really asks (`asks` in data/holders.json), each answered in one or two short sentences with its source.
# A date belongs in `when`, which calls it a target (or says it is proposed or approved): an answer with a year in it goes stale unseen.
ASK_KEYS=('exposed','later','enough','private','past')
ASK_LINE={'en':95,'zh':40}
ASK_BAN={'en':re.compile(r'\b(?:safe|secure|quantum[- ]proof|unbreakable|buy|sell|invest\w*|price)\b',re.I),'zh':re.compile(r'安全|后量子|投资|价格|买入|卖出')}
WHEN_DATE=re.compile(r'20\d\d')
WHEN_SAID={'en':re.compile(r'\b(?:targets?|intend\w*|proposed|approved|mentions)\b',re.I),'zh':re.compile(r'目标|打算|提议|投票通过|提到')}
def ask_sentences(t,lang):
    return [x.strip() for x in re.findall(r'[^。！？]+[。！？]*' if lang=='zh' else r'.+?(?:[.!?](?= [A-Z0-9])|$)',t) if x.strip()]
def asks_errors(chains,holders):
    out=[]
    for c in chains:
        cid,h=c['id'],holders.get(c['id']) or {}
        when=h.get('when') or {}
        for lang in ('en','zh'):
            if WHEN_DATE.search(when.get(lang) or '') and not WHEN_SAID[lang].search(when[lang]):
                out.append(f'{cid}.when.{lang}: gives a date without calling it a target: {when[lang]}')
        asks=h.get('asks')
        if asks is None: continue
        keys=[a.get('k') for a in asks]
        if not keys or any(k not in ASK_KEYS for k in keys) or keys!=sorted(set(keys),key=ASK_KEYS.index):
            out.append(f'{cid}.asks: each of {", ".join(ASK_KEYS)} at most once, in this order: {keys}')
        own=json.dumps(c,ensure_ascii=False)+json.dumps({k:v for k,v in h.items() if k!='asks'},ensure_ascii=False)
        for a in asks:
            w=f"{cid}.asks.{a.get('k')}"
            for lang in ('en','zh'):
                t=(a.get(lang) or '').strip()
                if not t:
                    out.append(f'{w}.{lang}: empty'); continue
                ss=ask_sentences(t,lang)
                if len(ss)>3 or any(len(x)>ASK_LINE[lang] for x in ss):
                    out.append(f'{w}.{lang}: at most 3 sentences of {ASK_LINE[lang]} characters: {t}')
                if not t.endswith('。' if lang=='zh' else '.'):
                    out.append(f'{w}.{lang}: whole sentences: {t}')
                if ASK_BAN[lang].search(t):
                    out.append(f'{w}.{lang}: "{ASK_BAN[lang].search(t).group(0)}" is a verdict or advice, not a fact: {t}')
                if WHEN_DATE.search(t):
                    out.append(f'{w}.{lang}: a date goes in `when`, as a target: {t}')
                new=sorted({s for s in SCHEMES.findall(t) if s.lower() not in own.lower()})
                if new:
                    out.append(f"{w}.{lang}: names {', '.join(new)}, which the chain's own record does not")
            src=a.get('src') or []
            if not src:
                out.append(f'{w}: no source')
            for s in src:
                u=s.get('url') or ''
                if not u.startswith('https://') or not s.get('en') or not s.get('zh'):
                    out.append(f'{w}: a source has an https address and a name in both languages: {s}')
                if re.match(r'https://(?:[\w-]+\.)*(?:x|twitter)\.com(?:/|$)',u):
                    out.append(f'{w}: rests on an X post: {u}')
    return out


def stage_text_errors(chains,holders,edge):
    """Text that names a stage still to come must name one above the chain's stage now, and an edge case about a chain
    (section id = chain id) must show the chain's stage now in its heading."""
    out=[]; st={c['id']:c['stage'] for c in chains}
    def ahead(cid,where,obj):
        for t in json_strings(obj):
            for m in NEXT_STAGE.finditer(t):
                n=int(next(g for g in m.groups() if g))
                if n<=st[cid]:
                    out.append(f"{where}: says \"{m.group(0)}\" but {cid} is at stage {st[cid]} now: {t[:90]}")
    for c in chains:
        ahead(c['id'],f"chains.json {c['id']} four.next",(c.get('four') or {}).get('next'))
    for cid,h in holders.items():
        if cid in st: ahead(cid,f"holders.json {cid} signal",(h or {}).get('signal'))
    for sec in edge.get('sections',[]):
        if sec.get('id') in st:
            for t in json_strings(sec.get('h')):
                for m in HEAD_STAGE.finditer(t):
                    if int(m.group(1))!=st[sec['id']]:
                        out.append(f"pages/edge-cases.json {sec['id']}: heading says stage {m.group(1)}; the chain is at stage {st[sec['id']]}: {t}")
    return out


# 0.7.29 (final acceptance, 12-23): the same fact is written in several files and only some were updated. A sentence about now
# (share line, For holders, the four answers, latest step, recent work, stage and algorithm lines) may not still promise a
# step that a dated timeline row records as done, and may not call a proposal Draft or Final against its latest dated row.
NOW_FIELDS=('holder_can_use_today','stage_basis','algo','note','migration','agility_note')
def now_texts(c,holders,lines):
    """(where, text) for every sentence of a chain that describes the present, in both languages."""
    cid=c['id']; out=[]
    def add(where,obj):
        for t in json_strings(obj):
            if isinstance(t,str) and t.strip(): out.append((where,t))
    for f in NOW_FIELDS: add(f'chains.json {cid}.{f}',c.get(f))
    for f in ('today','watch','next','can'): add(f'chains.json {cid}.four.{f}',(c.get('four') or {}).get(f))
    ls=c.get('latest_step') or {}
    add(f'chains.json {cid}.latest_step',{'en':ls.get('text'),'zh':ls.get('zh')})
    rw=c.get('recent_work') or {}
    add(f'chains.json {cid}.recent_work',{'en':rw.get('en'),'zh':rw.get('zh')})
    h=holders.get(cid) or {}
    for f in ('today','signal','action','signal_items','answer','signs','when'): add(f'holders.json {cid}.{f}',h.get(f))
    add(f'holders.json {cid}.asks',[{'en':a.get('en'),'zh':a.get('zh')} for a in h.get('asks') or []])
    ln=lines.get(cid) or {}
    add(f'share-lines.json {cid}',{'en':ln.get('en'),'zh':ln.get('zh')})
    st=STEPS.load()['chains'].get(cid) or {}
    for r in PARTS.load()['chains'].get(cid) or []: add(f"parts.json {cid}.{r['part']}",{'en':r.get('en'),'zh':r.get('zh')})
    for x in (st.get('need'),st.get('now')): add(f'steps.json {cid}',{l:(x or {}).get(l) for l in ('en','zh')})
    return out

def past_rows(c,today):
    return [m for m in c.get('milestones',[]) if re.fullmatch(r'\d{4}-\d{2}-\d{2}',m.get('date') or '') and m['date']<=today and not m.get('checked')]

def row_text(m):
    return ' '.join(x for x in (m.get('name'),m.get('zh'),(m.get('status') or {}).get('en'),(m.get('status') or {}).get('zh'),m.get('source_url')) if x)

FUT_TESTNET=re.compile(r'\btestnet (?:is |was )?(?:expected|planned|scheduled|targeted|due)\b|\b(?:expect\w*|plan\w*|target\w*) (?:a |the |its )?testnet\b|测试网(?:预计|计划|拟|将于)|(?:预计|计划)[^。；]{0,10}测试网',re.I)
NOT_RELEASED=re.compile(r'not (?:yet )?(?:a |in a |in any )?(?:GitHub )?release|is not released|尚未(?:作为 GitHub 版本)?发布|(?:还没|尚未)(?:进入|有)(?:正式版本|GitHub 发布版)',re.I)
NOT_MERGED=re.compile(r'\bto (?:be )?merge\b|being merged|\bnot (?:yet )?merged\b|(?:still )?an open pull request|未合并|是否合并',re.I)
VERSION=re.compile(r'(?<![\w.])v?(\d+\.\d+(?:\.\d+)?)(?![\w.])')
PRNUM=re.compile(r'(?:pull request|PR) #(\d+)',re.I)
def done_step_errors(chains,holders,lines,today):
    """A present-tense sentence that still promises a testnet, a release or a merge which a dated timeline row records as done."""
    out=[]
    for c in chains:
        rows=past_rows(c,today)
        for where,t in now_texts(c,holders,lines):
            if FUT_TESTNET.search(t):
                done=[m for m in rows if m.get('type')=='testnet']
                if done: out.append(f'{where}: says a testnet is still to come, but the {done[-1]["date"]} row records it: {t[:110]}')
            for clause in re.split(r'[;；。]|\.\s',t):
                if NOT_RELEASED.search(clause):
                    for v in VERSION.findall(clause):
                        rel=[m for m in rows if (re.match(r'released\b',(m.get('status') or {}).get('en') or '',re.I) or ((m.get('status') or {}).get('zh') or '').startswith('已发布')) and re.search(r'(?<![\d.])v?'+re.escape(v)+r'(?![\d.])',row_text(m))]
                        if rel: out.append(f'{where}: says {v} is not released, but the {rel[-1]["date"]} row records the release: {t[:110]}')
                if NOT_MERGED.search(clause):
                    for n in PRNUM.findall(clause):
                        mer=[m for m in rows if ((m.get('status') or {}).get('en') or '').lower().startswith('merged') and re.search(r'(?:pull request|PR) #'+n+r'\b|/pull/'+n+r'\b',row_text(m),re.I)]
                        if mer: out.append(f'{where}: says pull request #{n} is not merged, but the {mer[-1]["date"]} row records the merge: {t[:110]}')
    return out

# 0.7.30: a scheme or parameter set that only milestones we have not read or confirmed name (Bittensor's ML-DSA-44 block signatures:
# the project's docs) is attributed wherever a sentence about now names it, never stated flatly
UNREAD=re.compile(r'not (?:yet )?(?:read|confirmed|verified) by us|could not (?:confirm|read|verify)|^Announced; not confirmed',re.I)
SAID={'en':re.compile(r"\b(?:docs?|documentation|document(?:s|ed)|says?|states?|stated|reports?|reported|per|according|announced|scheduled|approved|confirm(?:ed)?|voted?|ships)\b",re.I),
      'zh':re.compile(r'文档|称|据|声明|宣布|排期|排在|投票|核实|确认|提供')}
PARAM=re.compile(r'(?:ML-DSA|SLH-DSA|Falcon|FN-DSA|ML-KEM)-[A-Z0-9]+(?:-[0-9a-z]+)*')
def holder_copy_errors(chains,holders):
    """0.7.32: the page shows holders.json `today` and `action`. chains.json repeats them for people who download it; those copies had aged on 48 chains."""
    out=[]
    for c in chains:
        h=holders.get(c['id']) or {}; four=c.get('four') or {}
        for key,where,x in (('today','holder_can_use_today',c.get('holder_can_use_today')),('today','four.today',four.get('today')),('action','four.can',four.get('can'))):
            if h.get(key) and x and x!=h[key]: out.append(f"{c['id']} {where} differs from holders.json {key}, the text the page shows: write it there and copy it")
    return out

def unread_claim_errors(chains,holders,today):
    """A sentence about now that states flatly what only an unread or unconfirmed milestone says."""
    out=[]
    for c in chains:
        read_,unread=set(),set()
        for m in past_rows(c,today):
            t=' '.join(str(m.get(k) or '') for k in ('name','zh'))
            (unread if UNREAD.search((m.get('status') or {}).get('en') or '') else read_).update(PARAM.findall(t))
        only=unread-read_
        if not only: continue
        h=holders.get(c['id']) or {}; four=c.get('four') or {}
        for where,x in [('chains.json '+k,c.get(k)) for k in ('stage_basis','algo','holder_can_use_today')]+[('chains.json four.'+k,four.get(k)) for k in ('today','can')]+[('holders.json '+k,h.get(k)) for k in ('answer','signs','today','action')]:
            for lang in ('en','zh'):
                for clause in re.split(r'[;；。]|\.\s',((x or {}).get(lang) or '') if isinstance(x,dict) else ''):
                    hit=[p for p in PARAM.findall(clause) if p in only]
                    if hit and not SAID[lang].search(clause):
                        out.append(f"{where} {c['id']}.{lang}: states {hit[0]} flatly, but its milestone says we have not read or confirmed it; name who says so: {clause.strip()[:110]}")
    return out

PROP=re.compile(r'\b(SIP|BEP|EIP|BIP|NEP|CIP|ZIP|HIP|LIP|TIP|MIP|FIP|SIMD|ACP|XLS|KIP|AIP)[- ]?(\d+)\b')
STATUS_EN=re.compile(r'\b(Draft|Final|Review|Last Call|Living|Stagnant|Withdrawn|Accepted|Implemented|Activated)\b')
STATUS_ZH={'草案':'Draft','终稿':'Final','审阅中':'Review'}
def prop_id(m): return f'{m.group(1)}-{m.group(2)}'
def row_status(m):
    """{proposal id: status} that one timeline row states: a sentence naming one proposal and a status word (the last one, so
    "from Draft to Final" is Final), or the row's status line when the row names one proposal."""
    st={}
    for sent in re.split(r'[;。；]|\.\s',m.get('name') or ''):
        ids={prop_id(x) for x in PROP.finditer(sent)}
        w=STATUS_EN.findall(sent)
        if len(ids)==1 and w and not re.search(r'\bmerged\b(?! as)',sent.split(w[-1])[0][-12:]):
            st[ids.pop()]=w[-1]
    ids={prop_id(x) for x in PROP.finditer(m.get('name') or '')}
    s0=STATUS_EN.match((m.get('status') or {}).get('en') or '')
    if len(ids)==1 and s0: st.setdefault(next(iter(ids)),s0.group(1))
    return st
NOW_STATUS=[re.compile(r'\b(?P<id>(?:SIP|BEP|EIP|BIP|NEP|CIP|ZIP|HIP|LIP|TIP|MIP|FIP|SIMD|ACP|XLS|KIP|AIP)[- ]?\d+)\s*\((?P<w>Draft|Final|Review)\)'),
            re.compile(r'\b(?P<id>(?:SIP|BEP|EIP|BIP|NEP|CIP|ZIP|HIP|LIP|TIP|MIP|FIP|SIMD|ACP|XLS|KIP|AIP)[- ]?\d+)\b[^.;]{0,60}?\b(?:is|remains|still)\b(?: still)?(?: an?| marked)? (?P<w>[Dd]raft|[Ff]inal|in Review)\b'),
            re.compile(r'(?P<id>(?:SIP|BEP|EIP|BIP|NEP|CIP|ZIP|HIP|LIP|TIP|MIP|FIP|SIMD|ACP|XLS|KIP|AIP)[- ]?\d+)（(?P<w>草案|终稿)）'),
            re.compile(r'(?P<id>(?:SIP|BEP|EIP|BIP|NEP|CIP|ZIP|HIP|LIP|TIP|MIP|FIP|SIMD|ACP|XLS|KIP|AIP)[- ]?\d+)[^。；]{0,30}?(?:仍是|仍为|已定为|已是|现为)(?P<w>草案|终稿|审阅中)')]
def proposal_status_errors(chains,holders,lines,today):
    """"Draft" or "Final" for a proposal in a sentence about now must be the status of its latest dated timeline row that states one."""
    out=[]
    for c in chains:
        last={}
        for m in sorted(past_rows(c,today),key=lambda m:sort_day(m['date'])):
            last.update(row_status(m))
        for where,t in now_texts(c,holders,lines):
            for rx in NOW_STATUS:
                for m in rx.finditer(t):
                    pid=re.sub(r'^([A-Z]+)[- ]?','\\1-',m.group('id'))
                    w=m.group('w'); w=STATUS_ZH.get(w,w).replace('in Review','Review').capitalize() if w not in STATUS_ZH else STATUS_ZH[w]
                    if pid in last and last[pid].lower()!=w.lower():
                        out.append(f'{where}: calls {pid} {w}, but its latest timeline row says {last[pid]}: {t[:110]}')
    return out

def notes_errors(root=ROOT, site=None):
    """What breaks the /notes/ withdrawal: note files in data/notes/ or a text page using the slug, in the source; and, in a
    built site (when given), any page under notes/ or zh/notes/ that is not one of the four redirect pages, a redirect page
    that is indexable or does not redirect, or a /notes/ address in the sitemap."""
    out=[]
    out+=[f'data/notes/{f.name}: /notes/ is withdrawn; this content belongs on a page that is still published' for f in sorted((root/'data/notes').glob('*.json'))]
    for f in sorted((root/'data/pages').glob('*.json')):
        if json.loads(f.read_text(encoding='utf-8')).get('slug')=='notes':
            out.append(f'data/pages/{f.name}: the slug "notes" is withdrawn')
    if site is not None:
        site=Path(site)
        for top in ('notes','zh/notes'):
            for f in sorted((site/top).rglob('*')) if (site/top).is_dir() else []:
                if f.is_dir():
                    continue
                rel=f.relative_to(site).as_posix()
                page=rel[:-len('index.html')] if rel.endswith('/index.html') else None
                if page not in NOTES_REDIRECT_PAGES:
                    out.append(f'{rel}: only the four redirect pages may be published under /notes/')
                    continue
                h=f.read_text(encoding='utf-8')
                checks=(('noindex',r'<meta name="robots" content="noindex">'),('a meta refresh',r'<meta http-equiv="refresh" content="0; url=[^"]+/edge-cases/#[a-z0-9-]+">'),
                        ('a canonical link to the edge case',r'<link rel="canonical" href="https://[^"]+/edge-cases/#[a-z0-9-]+">'))
                out+=[f'{rel}: a redirect page needs {what}' for what,rx in checks if not re.search(rx,h)]
                if re.search(r'<main\b|<article\b|<h[1-6]\b',h) or len(re.findall(r'<p\b',h))!=1:
                    out.append(f'{rel}: a redirect page has one line with a link and no content')
        for name in ('sitemap.xml',):
            sm=site/name
            if sm.exists() and re.search(r'<loc>[^<]*/notes/',sm.read_text(encoding='utf-8')):
                out.append(f'{name} lists a /notes/ address; the redirect pages stay out of it')
    return out

# 0.7.3 wording: one word per idea (the word list in data/retired-terms.json), and the Chinese "档" is gone for "阶段".
DANG=re.compile(r'(?<![文存归])档(?!案)')
STRING_LITERAL=re.compile(r'"((?:[^"\\\n]|\\.)*)"|\'((?:[^\'\\\n]|\\.)*)\'|`((?:[^`\\]|\\.)*)`')
UI_FILES=('scripts/site/app.js','scripts/site/search.js','scripts/site/say.js','scripts/site/cards.js','scripts/build_site.py','scripts/og_image.py','scripts/embeds.py','scripts/export.py','scripts/patrol.py','scripts/triage.py')

def dang_errors(text,where):
    """Lines of a text where the Chinese word 档 appears on its own: 文档, 存档, 归档 and 档案 are other words and pass."""
    out=[]
    for n,line in enumerate(text.splitlines(),1):
        m=DANG.search(line)
        if m:
            out.append(f'{where}:{n}: write "阶段" (stage) instead of "档": …{line[max(0,m.start()-10):m.end()+10].strip()}…')
    return out

def zh_quote_errors(root):
    """0.7.43: a Chinese sentence quotes with 「」, never “ ”: every string with Chinese in it, in every data file."""
    out=[]
    def walk(x,at):
        if isinstance(x,dict):
            for k,v in x.items(): walk(v,f'{at}.{k}')
        elif isinstance(x,list):
            for i,v in enumerate(x): walk(v,f'{at}[{i}]')
        elif isinstance(x,str) and re.search('[“”]',x) and re.search('[\u4e00-\u9fff]',x):
            i=re.search('[“”]',x).start(); out.append(f'{at}: write 「」 instead of “ ” in Chinese: …{x[max(0,i-12):i+16]}…')
    for p in sorted((root/'data').rglob('*.json')): walk(json.loads(p.read_text(encoding='utf-8')),p.relative_to(root).as_posix())
    return out

def retired_hits(strings,terms,where):
    """Retired words in a list of strings: "exact" matches a whole string, "contains" any part of one."""
    out=[]
    for s in strings:
        for t in terms:
            if t['match']=='page':  # looked for in the built pages (page_hits)
                continue
            if (s==t['term']) if t['match']=='exact' else (t['term'] in s):
                out.append(f"{where}: retired wording \"{t['term']}\"; now \"{t['now']}\" (data/retired-terms.json)")
    return out

def page_text(html):
    """The words a reader sees on a page, one line a piece; what stands in an attribute (a tip, a label) is left out."""
    t=re.sub(r'(?s)<(script|style|template|noscript)\b.*?</\1>',' ',html[html.find('<body'):] if '<body' in html else html)
    t=re.sub(r'</(?:p|li|dd|dt|div|h\d|tr|td|th|section|summary|figcaption|blockquote)>|<br ?/?>','\n',t)
    return re.sub(r'[ \t]+',' ',unescape(re.sub(r'<[^>]+>','',t)).replace('\u00a0',' '))

def page_hits(html,terms,where):
    """0.7.61: retired sentences on a built page: the terms marked "page", and the patterns of match "page"."""
    text=page_text(html)
    return [f"{where}: retired wording \"{t['term']}\"; now \"{t['now']}\" (data/retired-terms.json)" for t in terms
            if (re.search(t['term'],text) if t['match']=='page' else t.get('page') and t['term'] in text)]

def json_strings(x):
    if isinstance(x,str):
        yield x
    elif isinstance(x,dict):
        for v in x.values():
            yield from json_strings(v)
    elif isinstance(x,list):
        for v in x:
            yield from json_strings(v)

def wording_errors(root=ROOT):
    """Two checks, archive/ left out: no "档" in the Chinese text (README.zh-CN.md, the data, docs and the site scripts),
    and none of the retired words (data/retired-terms.json) in an interface string or a data text."""
    root=Path(root)
    out=[]
    files=[p for p in sorted((root/'data').rglob('*.json'))]+[p for p in sorted((root/'docs').glob('*.md'))]
    files+=[root/'README.zh-CN.md']+[p for p in sorted((root/'scripts').rglob('*')) if p.suffix in ('.py','.js','.html','.css') and p.name!='validate.py']
    for p in files:
        if p.is_file() and p.name!='retired-terms.json' and 'archive' not in p.relative_to(root).parts:
            out+=dang_errors(p.read_text(encoding='utf-8'),p.relative_to(root).as_posix())
    terms=json.loads((root/'data/retired-terms.json').read_text(encoding='utf-8'))['terms']
    for rel in UI_FILES:
        f=root/rel
        if f.is_file():
            strings=[next(g for g in m.groups() if g is not None) for m in STRING_LITERAL.finditer(f.read_text(encoding='utf-8'))]
            out+=retired_hits(strings,terms,rel)
    for p in sorted((root/'data').rglob('*.json')):
        if p.name!='retired-terms.json':
            rel=p.relative_to(root).as_posix()  # the record of what a version changed names the old words; the built pages are read for them (page_hits)
            out+=retired_hits(json_strings(json.loads(p.read_text(encoding='utf-8'))),[t for t in terms if not (t.get('page') and rel.startswith('data/changes/'))],rel)
    out+=zh_quote_errors(root)
    return sorted(set(out))

def validate():
    projects=read('projects.json')['projects']
    parameters=read('signature-sizes.json')['parameters']
    sources=read('sources.json')['sources']
    release=read('release.json')
    oas=read('openapi.json')
    require(oas['info']['version']==release['version'],f"data/openapi.json info.version is {oas['info']['version']}; release.json says {release['version']}")
    require(oas['paths']['/data/chains/{id}.json']['get']['responses']['200']['content']['application/json']['schema']['$ref']=='schema/chain-v1.json'
            and (ROOT/'data'/'schema'/'chain-v1.json').exists(),'data/openapi.json must point the chain file at data/schema/chain-v1.json')
    from embeds import DATA_LICENSE
    for name in ('chains.json','sources.json','network.json'):
        require(read(name).get('license')==DATA_LICENSE,f'{name} starts with the license block in scripts/embeds.py (DATA_LICENSE)')
    for rows,name in [(projects,'project'),(parameters,'parameter'),(sources,'source')]:
        unique(rows,name)
    ids={s['id'] for s in sources}
    for s in sources:
        u=urlsplit(s['url'])
        require(u.scheme=='https' and u.hostname and not u.username and not u.password,
                f"Invalid source URL: {s['id']}")
        require(s['supports'] and s['source_type'],f"Missing source scope: {s['id']}")
    for p in projects+parameters:
        require(p['sources'] and all(s in ids for s in p['sources']),f"Missing citation: {p['id']}")
    for p in projects:
        date.fromisoformat(p['last_reviewed'])
        require(p['network_status'] in {'mainnet','testnet','devnet','demo','planned'},f"Network scope: {p['id']}")
        require(isinstance(p['timeline_year'],int) and 2000<=p['timeline_year']<=date.fromisoformat(p['last_reviewed']).year,f"Milestone year: {p['id']}")
        for field in ['name','ticker','consensus','timeline_milestone','milestone_note','consensus_note','signing_note','agility_note','caveat']:
            require(bool(p[field].strip()),f"Empty {field}: {p['id']}")
        require(p['crypto_uses'] and all(u['scheme'] and u['family'] and u['scope'] for u in p['crypto_uses']),f"Missing crypto role: {p['id']}")
    for p in parameters:
        for field in ['public_key_bytes','signature_bytes']:
            require(type(p[field]) is int and p[field]>0,f"Invalid byte size: {p['id']}")
        require(p['nist_category'] in {None,1,2,3,4,5},f"Invalid category: {p['id']}")
        require(p['family'] in {'classical','lattice-based','hash-based','multivariate'},f"Non-signature family: {p['id']}")
        require(type(p['shown_in_published_chart']) is bool,f"Chart inclusion must be Boolean: {p['id']}")
    generated=outputs()
    require({c['path'] for c in release['charts']}=={k for k in generated if k.startswith('charts/')},'release.json must list the generated charts')
    for relative,text in generated.items():
        require((ROOT/relative).read_text(encoding='utf-8')==text,f'Generated file is stale: {relative}; run scripts/export.py')
    # The README's top figures are the website's home-page figures, counted from chains.json by build_site.headline().
    from export import site_summary_en, site_summary_zh
    for relative,block in (('README.md',site_summary_en()),('README.zh-CN.md',site_summary_zh())):
        require(block in (ROOT/relative).read_text(encoding='utf-8'),f'{relative}: the figures at the top must equal the website figures counted from the data; run scripts/export.py')
    # docs/projects.md headings become anchors; badge and table links use the project ID.
    for p in projects:
        require(re.sub(r'[^a-z0-9 -]','',p['name'].lower()).replace(' ','-')==p['id'],f"ID must match the heading anchor: {p['id']}")
    # These are scope safeguards for the original snapshot, not security ratings.
    by_name={p['name']:p for p in projects}
    require(by_name['QANplatform']['network_status']=='testnet','QANplatform snapshot must retain testnet scope')
    require(by_name['Mochimo']['consensus']=='PoW','Mochimo consensus follows the public node code (PoW); the website PoS claim stays in consensus_note')
    require('L2' in by_name['Starknet']['consensus'],'Starknet snapshot must retain L2 scope')
    validate_research()
    validate_chains()
    errs=corrections_errors(read('chains.json')['chains'])
    require(not errs,'Corrections out of date:\n  '+'\n  '.join(errs))
    errs=x_community_errors()
    require(not errs,'x_community.json:\n  '+'\n  '.join(errs))
    errs=consensus_errors(read('chains.json')['chains'],read('token-economics.json'))
    bad=same_fact_errors(read('chains.json')['chains'],read('token-economics.json'))
    require(not bad,'One fact, two answers on a page:\n'+'\n'.join('  '+x for x in bad))
    bad=issuance_errors(read('token-economics.json'))
    require(not bad,'Issuance category contradicts the note:\n'+'\n'.join('  '+x for x in bad))
    require(not errs,'Consensus names (0.7.3 N):\n  '+'\n  '.join(errs))
    bad=wording_errors()
    require(not bad,'Wording (0.7.3):\n'+'\n'.join('  '+x for x in bad[:60]))
    bad=notes_errors()
    require(not bad,'/notes/ is withdrawn:\n'+'\n'.join('  '+x for x in bad))
    bad=holder_stage_errors(read('chains.json')['chains'],read('holders.json'))
    require(not bad,'For holders out of date:\n'+'\n'.join('  '+x for x in bad))
    bad=PARTS.errors(PARTS.load(),read('chains.json')['chains'])
    require(not bad,'data/parts.json:\n  '+'\n  '.join(bad))
    bad=STEPS.errors(read('steps.json'),read('chains.json')['chains'])
    require(not bad,'The steps of a chain page (data/steps.json, 0.7.31):\n'+'\n'.join('  '+x for x in bad))
    bad=SAID_PAIRS.errors(read('said.json'),read('chains.json')['chains'],read('steps.json'))
    require(not bad,'What a project said and what we found (data/said.json, 0.7.37):\n'+'\n'.join('  '+x for x in bad))
    bad=holder_copy_errors(read('chains.json')['chains'],read('holders.json'))
    require(not bad,'One text, two versions (0.7.32):\n'+'\n'.join('  data/chains.json '+x for x in bad))
    bad=answer_errors(read('chains.json')['chains'],read('holders.json'))
    require(not bad,'Where a holder stands, the signature now and the plan (0.7.30):\n'+'\n'.join('  data/holders.json '+x for x in bad))
    bad=holder_facts_errors(read('chains.json')['chains'],read('holders.json'))
    require(not bad,'The signature sentence and the official calls of a chain page (0.7.45):\n'+'\n'.join('  '+x for x in bad))
    bad=asks_errors(read('chains.json')['chains'],read('holders.json'))
    require(not bad,'Holder questions and plan timing (0.7.31):\n'+'\n'.join('  data/holders.json '+x for x in bad))
    bad=stage_text_errors(read('chains.json')['chains'],read('holders.json'),read('pages/edge-cases.json'))
    require(not bad,'Text naming a stage is out of step with the stage (0.7.4):\n'+'\n'.join('  '+x for x in bad))
    today=__import__('datetime').datetime.now(__import__('datetime').timezone.utc).strftime('%Y-%m-%d')
    bad=done_step_errors(read('chains.json')['chains'],read('holders.json'),read('share-lines.json'),today)
    require(not bad,'A sentence about now promises a step the timeline records as done (0.7.29):\n'+'\n'.join('  '+x for x in bad))
    bad=unread_claim_errors(read('chains.json')['chains'],read('holders.json'),today)
    require(not bad,'A flat statement about something its own milestone says we have not read or confirmed (0.7.30):\n'+'\n'.join('  '+x for x in bad))
    bad=proposal_status_errors(read('chains.json')['chains'],read('holders.json'),read('share-lines.json'),today)
    require(not bad,'Draft or Final for a proposal differs from its latest timeline row (0.7.29):\n'+'\n'.join('  '+x for x in bad))
    bad=review_data_errors(read('chains.json')['chains'],read('stage-history.json'),[('holders.json',read('holders.json'))])
    require(not bad,'Data text (双语审稿 §4):\n'+'\n'.join('  '+x for x in bad[:60]))
    bad=chain_step_errors(read('stage-history.json'))
    require(not bad,'Did the chain take a step, or did only the rating change (data/stage-history.json, 0.7.60):\n'+'\n'.join('  '+x for x in bad))
    bad=restage_errors(read('chains.json')['chains'],read('stage-history.json'))
    require(not bad,'Data after a stage change (双语审稿 §4):\n'+'\n'.join('  '+x for x in bad))
    bad=listed_errors(read('chains.json')['chains'],read('stage-history.json'),first_release_ids())
    require(not bad,'A chain added after the first release needs its first listing in stage-history.json (the "New" tag):\n'+'\n'.join('  '+x for x in bad))
    import listing
    bad=listing.listing_errors(read('chains.json')['chains'])+listing.listing_errors(read('projects.json')['projects'])
    require(not bad,'Listing bar (data/chains.json "listing"):\n'+'\n'.join('  '+x for x in bad))
    bad=listing.outside_rule_errors(read('chains.json')['chains'],ever_top_ids())
    require(not bad,'Which chains are listed (docs/stages.md):\n'+'\n'.join('  '+x for x in bad))
    bad=listing.age_errors(read('chains.json')['chains'],read('holders.json'))
    require(not bad,'A chain pending listing states an age that goes false by itself (0.7.30):\n'+'\n'.join('  '+x for x in bad))
    bad=listing.removed_errors(listing.removed(),{c['id'] for c in read('chains.json')['chains']})
    require(not bad,'data/removed.json:\n'+'\n'.join('  '+x for x in bad))
    from build_site import site_all
    bad=check_day_errors([v for vs in site_all()[4:] for v in vs])
    require(not bad,'Two days for one check on a page (0.7.41):\n'+'\n'.join('  '+x for x in bad))
    require(listing.TOP_N==TOP_N,'scripts/listing.py TOP_N must equal TOP_N in scripts/rank.py')
    print(f"OK: {len(projects)} projects, {len(parameters)} size references, {len(sources)} sources, generated charts, tables and README summaries")

def check_day_errors(views):
    """0.7.41: a page says once when it was checked. Every day a page gives for a check of ours ("We checked on ...: no post-quantum plan",
    "no explorer found (checked ...)", "As of ..., no public work found") is the day in its header, read from the views the pages are made of."""
    from build_site import OWN_DAY, chain_date
    out=[]
    for v in views:
        said=[('nothing_public',(v.get('nothing') or {}).get('checked'))]
        if v['latest']['checked'] or v.get('nothing'):
            said+=[('latest_step',v['latest']['date'])] if v['latest']['checked'] else []
            said+=[('latest_step text',d) for l in ('en','zh') for d in OWN_DAY.findall(v['latest'][l] or '')]
        said+=[('network.view_none',d) for l in ('en','zh') for d in OWN_DAY.findall((v['net']['block'].get('noview') or {}).get(l) or '')]
        out+=[f"{v['id']}: its page says checked on {d} ({k}), its header {chain_date(v)}" for k,d in said if d and d!=chain_date(v)]
    return out


def ever_top_ids():
    """The chains that had a market-cap rank in a released version (archive/v/*/data/chains.json): one that dropped out of the
    top TOP_N keeps its place."""
    out=set()
    for f in (ROOT/'archive'/'v').glob('*/data/chains.json'):
        a=json.loads(f.read_text(encoding='utf-8'))
        out|={c['id'] for c in (a if isinstance(a,list) else a['chains']) if c.get('mcap_rank') is not None}
    return out


def first_release_ids():
    """The chains of the first release (0.5), as its archive keeps them: the only chains without a first entry in
    data/stage-history.json."""
    a=json.loads((ROOT/'archive'/'v'/'0.5'/'data'/'chains.json').read_text(encoding='utf-8'))
    return {c['id'] for c in (a if isinstance(a,list) else a['chains'])}


def listed_errors(chains,hist,first_ids):
    """A chain added after the first release has hist['first'][id] (date and version): the page's and the images' "New"
    tag reads it for 14 days (专页 12-10). Without it the chain would silently count as one of the first release's."""
    first=hist.get('first',{})
    out=[f"{c['id']}: no first entry in stage-history.json (add {{\"date\": \"<the day it is listed>\", \"version\": \"<release>\"}})"
         for c in chains if c['id'] not in first and c['id'] not in first_ids]
    out+=[f"{k}: first entry without a date" for k,v in first.items() if not re.fullmatch(r'\d{4}-\d{2}-\d{2}',str(v.get('date','')))]
    return out


DESC_META=re.compile(r'<meta (?:name|property)="(?:description|og:description|twitter:description)" content="([^"]*)"')
SVG_TEXT=re.compile(r'<svg\b[^>]*?aria-label="([^"]+)"|<title>([^<]+)</title>')

def description_errors(site):
    """0.7.4 (12-09): a page's description (meta, og: and twitter:) is the one written for it, never text picked up from a
    chart: the three are the same and not empty, and none contains a chart's label (an svg aria-label or title on the page,
    such as the home sparkline's "posts per week, <dates>"), which search results and link previews would show."""
    out=[]
    site=Path(site)
    for f in sorted(site.rglob('index.html')):
        h=f.read_text(encoding='utf-8')
        rel=f.relative_to(site).as_posix()
        ds=DESC_META.findall(h)
        if not ds:
            continue
        if len(set(ds))!=1 or not ds[0].strip():
            out.append(f'{rel}: description, og:description and twitter:description must be the same, non-empty text')
        if re.search(r'(…|\.\.\.|[，、；：的和与或]|\b(and|or|but|the|an?|of|to|in|on|at|by|for|with|that|is|are|yet))$', ds[0].strip(), re.I):  # 12-16: a cut text: it ends in "…" or on a word that needs another after it
            out.append(f'{rel}: the description stops in the middle of a sentence: ...{ds[0].strip()[-40:]}')
        head_end=h.find('</head>')
        charts={(a or b).strip() for a,b in SVG_TEXT.findall(h[head_end:])}
        out+=[f'{rel}: the description contains the chart label "{c}"' for c in sorted(charts) if len(c)>=8 and c in ds[0]]
    return out

def link_text_errors(site):
    """12-10: no link on a built page shows a raw address as its words ("github.com", "delvingbitcoin.org/t/…"): links are
    named by srcShort() in scripts/site/app.js or by their own label. Allowed: a file named by its own file name, and the
    site's own repository address in the page footer (a credit meant to be read and typed)."""
    import html as H
    from urllib.parse import urlsplit
    raw = re.compile(r'(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(/\S*)?')
    credit = 'github.com/Balance0014/post-quantum-blockchains'
    out = []
    for f in sorted(Path(site).rglob('*.html')):
        s = f.read_text(encoding='utf-8')
        for href, words in re.findall(r'<a [^>]*?href="(https?://[^"]+)"[^>]*>(.*?)</a>', s, re.S):
            t = H.unescape(re.sub(r'<[^>]+>', '', words)).replace('\u2197', '').strip()
            t = re.sub(r'^(lead|线索)\s*[:：]\s*', '', t)
            if not raw.fullmatch(t) or t == credit or t == urlsplit(href).path.rstrip('/').split('/')[-1]:
                continue
            out.append(f'{f.relative_to(site)}: "{t}" ({href})')
    return out


# 0.7.26 (独立验收 #5): a source on the updates page is named by its title, never by a file name ("README.md", "lib.rs"), a commit
# hash ("Commit 2cfe2da") or only its site ("filecoin.io page", "provenance.io PDF"); add the title to data/source-titles.json
FILE_LIKE = re.compile(r'(\.(md|rs|go|py|ts|js|sol|txt|json|ya?ml|toml|c|h|cpp|pdf)$|^(Commit|提交) [0-9a-f]{6,}$'
                       r'|^[a-z0-9-]+(\.[a-z0-9-]+)+ (home )?(page|PDF|file|code)$|^[a-z0-9-]+(\.[a-z0-9-]+)+ (首页|网页|文件|代码)$)', re.I)


def source_label_errors(site):
    import html as H
    out = []
    for f in sorted(Path(site).glob('**/changes/**/*.html')) + sorted(Path(site).glob('**/changes/*.html')):
        s = f.read_text(encoding='utf-8')
        for href, words in re.findall(r'<a [^>]*?href="(https?://[^"]+)"[^>]*>(.*?)</a>', s, re.S):
            t = H.unescape(re.sub(r'<[^>]+>', '', words)).replace('\u2197', '').replace('\u2060', '').strip()
            if FILE_LIKE.search(t):
                out.append(f'{f.relative_to(site)}: "{t}" ({href})')
    return sorted(set(out))


def major_errors(site):
    """One truth (0.7.14, A11): the number of chains flagged `major` in data/chains/index.json is the number the home sentence and llms.txt
    give as the major chains, in both languages; and every chain has the three added fields."""
    import re
    site=Path(site); out=[]
    idx=json.loads((site/'data'/'chains'/'index.json').read_text(encoding='utf-8'))['chains']
    n=sum(1 for c in idx if c.get('major') is True)
    for c in idx:
        for k in ('major','coverage','post_quantum_mainnet_since'):
            if k not in c: out.append(f'index.json: {c["id"]} has no {k}')
    for rel in ('index.html','zh/index.html'):
        # 0.7.45: the count stands in the title of the stage chart (the sentence under the question is gone)
        m=re.search(r'<h2 id="fig-stages-h">(?:\d+ of )?(\d+)(?:\xa0|&nbsp;| )(?:major chains|条主流链)',(site/rel).read_text(encoding='utf-8'))
        got=int(m.group(1)) if m else None
        if got!=n: out.append(f'{rel}: the title of the chart says {got} major chains, index.json flags {n}')
    llms=(site/'llms.txt').read_text(encoding='utf-8')
    m=re.search(r'Of the (\d+) major chains',llms)
    if not m or int(m.group(1))!=n: out.append(f'llms.txt: major chains {m and m.group(1)}, index.json flags {n}')
    return out


if __name__=='__main__':
    import argparse
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--site',help='check only the built website in this folder: nothing under /notes/ but the four redirect pages')
    args=ap.parse_args()
    if args.site:
        bad=notes_errors(site=args.site)
        require(not bad,'/notes/ is withdrawn:\n'+'\n'.join('  '+x for x in bad))
        print(f'OK: {args.site} publishes nothing under /notes/ but the {len(NOTES_REDIRECT_PAGES)} redirect pages')
        bad=description_errors(args.site)
        require(not bad,'Page descriptions (0.7.4):\n'+'\n'.join('  '+x for x in bad[:40]))
        print(f'OK: every page description in {args.site} is its own text, with no chart label in it')
        bad=link_text_errors(args.site)
        require(not bad,f'Links named by their raw address ({len(bad)}; name them with srcShort() in scripts/site/app.js):\n'+'\n'.join('  '+x for x in bad[:40]))
        print(f'OK: no link in {args.site} shows a raw address as its words')
        bad=source_label_errors(args.site)
        require(not bad,f'Sources on the updates page named like a file ({len(bad)}; add their titles to data/source-titles.json):\n'+'\n'.join('  '+x for x in bad[:40]))
        print(f'OK: every source on the updates pages of {args.site} is named by its title, not a file name')
        bad=major_errors(args.site)
        require(not bad,'Major chains (0.7.14):\n'+'\n'.join('  '+x for x in bad[:40]))
        print('OK: index.json, the title of the stage chart and llms.txt count the same major chains')
    else:
        validate()
