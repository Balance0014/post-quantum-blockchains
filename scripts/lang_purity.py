"""Each language's pages read in that language only.

  python3 scripts/lang_purity.py [--site _site]

English pages: no Chinese characters in anything a reader sees (text, tooltips, labels, the page description).
Chinese pages: Latin-script words only where they are names. A word passes when it is
  - on the list below (standards, algorithm and curve names, file formats, platforms and the like), or
  - part of a chain's name, ticker, id or alias in data/chains.json, or
  - a name the data writes the same way in both languages: it appears in the data's English text and in its
    Chinese text (a product, a repository, a proposal), or
  - a version or standard number: a word with a digit in it (v29, testnet4, Q1).
Everything else on a Chinese page is reported, so an English sentence or an untranslated label fails the build.
Chinese pages also fail on a half-width space right after full-width punctuation (。，：；！？、), including across
inline tags ("<b>不能。</b> 暂无"), since the punctuation already carries its own space.

Both languages also fail on a date written into a web address or path: the page script writes "2025-05-15" as
"15 May 2025" on English pages, and must never do so inside a link label like "example.org/2025-05-15-upgrade".

Locks from the bilingual review of 12-10 (双语审稿 §4), each red on the 0.7.4 pages and green after the fix:
  - English pages: no machine date (2026-12-09) in visible text, a hover title or a label read aloud (E1);
  - no raw "same" marker from the data where a source title belongs (P5/Z21);
  - no label said twice in one control, a hidden copy beside its visible copy ("排序排序", Z16);
  - no bracket or quote left open in a block of text, the sign of a cut in the wrong place (Z15);
  - English text: American spelling (no judgement, finalise, optimise, rumour, labelled), key names as Ed25519, Sr25519,
    secp256k1 and secp256r1, and no bare "PQ" before a word (post-quantum is spelled out; names such as PQ-WSH stay);
  - Chinese text: 破解比特币 is always followed by 的签名 (what a quantum computer would break is the signatures);
  - no retired Chinese chain name on a Chinese page: a chain whose Chinese page shows its English name keeps the old
    name only as a search term (zh_aliases in data/chains.json), never in the text (§4, the 12-10 renames).

Not checked, because they are not running text: scripts, styles, code samples (pre, code, kbd), elements marked
with another language (the language switch), link text that is a URL or a repository path, and metadata other than
the page title and description.
"""
import argparse
import json
import re
import sys
from html.parser import HTMLParser
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Names a Chinese page may use as they are. Case-sensitive: "PR" passes, "pr" does not.
# Purse: Quantum Purse, a wallet's name written the same in both languages of data/holders.json, which data_names() does not read (0.7.30).
# algokey: Algorand's command-line tool, named in data/holders.json (0.7.46).
# SoquShield: Soqucoin's phone wallet, for the same reason (0.7.43).
# libevm: Ava Labs' repository, named in the update of 16 Dec; the chain's own sentence no longer names it (0.7.30).
# SVM: the Solana virtual machine, written after its Chinese name as EVM is (SOON's introduction, 0.7.31).
# Linea, Scroll, Offchain (Labs), BoLD, (Security) Council: names on /ethereum-layer-2/ (0.7.31).
# OpenAI, Tornado Cash: names on /did-ai-break-bitcoin/ (0.7.34).
# JaredTate: the GitHub account of DigiByte's founder, shown as a source on its page (0.7.43).
# The services the address check asks (SoChain to TzKT), Trezor, CashAddr and tz… (address forms): /quantum-address-check/ (0.7.41).
# sum: the digit sum that a signature's parameters fix, beside n, k, a, d and h (Zcash, 0.7.63).
# PolyForm Shield: the name of the code's licence (0.7.54).
# A and Z: the name sort "名称 A–Z" (it passed before only because a data timestamp ended in "Z"; 0.7.4).
ALLOWED = set('''
UQ EQ
sum
A Z AI API CSV algokey LogicSig Balance Zhao ChenxingLi JaredTate Pages meme JSON JSONL HTML SVG PNG Markdown README UTC X GitHub Discussions Issues CC BY NC MIT PolyForm Shield BibTeX CFF RSS
OpenAI Tornado Cash ETHFALCON PRNG OV NIST FIPS SP CSWP IETF RFC ISO IR CNSA NSA PQC BSI ANSSI ETSI QR
ML DSA KEM SLH FN Falcon Dilithium CRYSTALS Kyber SPHINCS SHA SHA2 SHA3 SHAKE XMSS XMSSMT MT LMS HSS LM OTS WOTS CLSAG RedDSA NLSAG
UOV MAYO SNOVA QR-UOV Rainbow SQIsign FAEST MQOM SDitH HAWK CROSS LESS Mirath PERK RYDE BLISS NTRU qTESLA Picnic
ePrint Beullens Hess q v Gitea SIDH SIKE Shor LICENSE APA BibTeX PNG SVG
Grumpkin WebAuthn canister ECDSA EdDSA Ed25519 Ed448 Schnorr BLS secp256k1 secp256r1 P256 Curve25519 RSA ElGamal ZK STARK SNARK zk
PoW PoS DPoS PoX BFT KES VRF Rollup OP Stack L1 L2 EVM WASM VM SDK CLI RPC P2P UTXO DeFi NFT
BIP EIP ERC BEP ZIP CIP CPS LIP DIP KIP XIP AIP ACP HIP SIP PiRC TIP CHIP SIMD MIP FLIP PR
CoinGecko App Store
Computor DAC Qubitcoin Fhenix CIRG Cloudflare Anthropic Lean Module LWE search
OpenAPI Schema macOS Web Analytics cookie HMAC
Purse SoquShield
KOL
libevm ZKsync Era abewalletmlp
SVM
Linea Scroll Offchain BoLD Council
PublicNode Allnodes Pocket Network Mainnet xpub IP Cookie
SoChain Litecoin Space Cluster TronGrid Toncenter Chainz Nodely TzKT Trezor CashAddr tz
'''.split())
# Words no name on a Chinese page needs: an English sentence in the data's Chinese text let its own words through as names,
# since each also stands in the data's English text (0.7.32; found by planting one).
NOT_NAMES = set('''and or but with without from into if is are was were be been has have had not its it their they which when
while than then there'''.split())
CJK = re.compile(r'[㐀-鿿豈-﫿]')
LATIN = re.compile(r"[A-Za-z][A-Za-z0-9]*")
# Stripped before looking for words: links, hosts, paths, handles, colours, numbers with units, parameter names.
NOISE = [re.compile(p) for p in (
    r'https?://\S+', r'\S+/\S+', r'\b[\w-]+(?:\.[\w-]+)+(?:/\S*)?', r'(?:^|\s)/\S+', r'@\w+',  # paths before file names r'#[0-9a-fA-F]{3,8}\b',
    r'\b\w*_\w*\b', r'MPC-in-the-Head', r'\bMainnet Beta\b', r'\[bot\]', r'\b0x[0-9a-fA-F]+\b',
    r'(?<=发布页 )\S+',  # a release's tag is its name: "Quantaureum/qau 发布页 ghsa-security-fixes-2026-12-23" (12-26)
    r'\b(?=[0-9a-f]*[0-9])(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b')]  # a short commit id (53536cf)
SKIP_TAGS = {'script', 'style', 'pre', 'code', 'kbd', 'samp', 'svg', 'template', 'noscript'}
VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}
TEXT_ATTRS = ('data-def', 'data-title', 'data-tip', 'aria-label', 'placeholder', 'title', 'alt')
META_TEXT = {'description', 'og:title', 'og:description', 'og:image:alt', 'twitter:title', 'twitter:description', 'twitter:image:alt'}
# what a shared link shows: the card image and locale must be the page's language too (an English post once showed the
# English card under a Chinese title, because both languages used one image and nothing checked it)
# 0.7.5: each page's own card is drawn at deploy time in a folder per language (12-10: og/<lang>/<page>.png?v=<hash>);
# the site card and the archived chain cards keep their -zh suffix
SHARE_IMAGE = {'en': re.compile(r'^(?!.*/og/zh/).*(?:/og\.png|/[^/]+(?<!-zh)\.png)(?:\?v=[0-9a-f]{10})?$'),
               'zh': re.compile(r'/og/zh/.+\.png(?:\?v=[0-9a-f]{10})?$|-zh\.png$')}
SHARE_LOCALE = {'en': 'en_US', 'zh': 'zh_CN'}
# Chinese punctuation is full width and carries its own space: a half-width space after it shows as a gap.
ZH_PUNCT = '。，：；！？、'
ZH_GAP = re.compile(f'[{ZH_PUNCT}] ')
BLOCK = {'address', 'article', 'aside', 'blockquote', 'br', 'dd', 'details', 'div', 'dl', 'dt', 'figcaption', 'figure', 'footer',
         'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'section', 'summary', 'table',
         'tbody', 'td', 'th', 'thead', 'tr', 'ul'}


class Reader(HTMLParser):
    """The text a reader sees, with each piece's tag path for the report."""

    def __init__(self, page_lang):
        super().__init__(convert_charrefs=True)
        self.page_lang, self.stack, self.out = page_lang, [], []
        self.prev, self.gaps = '', []  # the text just before, across inline tags; spaces after Chinese punctuation
        self.share = {}  # og:image, twitter:image, og:locale and <html lang>
        self.fresh = False  # no tag but a span.nb-w since the last text: the text after it is the same run

    def skipping(self):
        return any(s[1] for s in self.stack)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'meta':
            key = a.get('name') or a.get('property')
            if key in META_TEXT and a.get('content') and not self.skipping():
                self.out.append(('meta', a['content']))
            if key in ('og:image', 'twitter:image', 'og:locale', 'og:title', 'og:image:alt', 'description'):
                self.share[key] = a.get('content') or ''
            return
        if tag == 'html':
            self.share['lang'] = a.get('lang') or ''
        if tag == 'span' and a.get('class') in ('nb-w', 'nb-l'):  # a hyphenated name kept on one line (app.js zhKeep): the text around it is one run
            self.stack.append(('span#nbw', False, False))
            return
        self.fresh = False
        lang = a.get('lang')
        other = bool(lang) and not lang.lower().startswith(self.page_lang)
        href = a.get('href') or ''
        # an outside link whose text is its own address or a repository path
        path_link = tag == 'a' and href.startswith('http')
        skip = tag in SKIP_TAGS or other or a.get('translate') == 'no'
        if not skip and not self.skipping():
            self.out += [(tag + '@' + k, v) for k, v in attrs if k in TEXT_ATTRS and v]
            self.gaps += [v for k, v in attrs if k in TEXT_ATTRS and v and ZH_GAP.search(v)]
        if tag in BLOCK:
            self.prev = ''
        elif skip:
            self.prev = 'x'  # a skipped name or code stands between the punctuation and what follows
        elif tag == 'span' and 'ssw' in (a.get('class') or '').split():
            self.prev = 'x'  # a scheme's colour mark stands between the colon and its name (0.7.60)
        if tag not in VOID:
            self.stack.append((tag, skip, path_link))

    def handle_endtag(self, tag):
        nbw = tag == 'span' and bool(self.stack) and self.stack[-1][0] == 'span#nbw'
        if nbw:
            self.stack.pop()
            return
        self.fresh = False
        if tag in BLOCK:
            self.prev = ''
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                return

    def handle_data(self, data):
        if not self.skipping():
            joined = self.prev[-1:] + data  # "<b>不能。</b> 暂无" is one run of text to the reader
            if ZH_GAP.search(joined):
                self.gaps.append((self.prev[-20:] + data).strip())
            self.prev = data
        if self.fresh and self.out and not self.skipping():  # text after a span.nb-w continues the run before it, spaces included
            self.out[-1] = (self.out[-1][0], self.out[-1][1] + data)
            return
        if data.strip() and not self.skipping():
            in_link = any(len(s) > 2 and s[2] for s in self.stack)
            self.fresh = True
            self.out.append(('a' if in_link else (self.stack[-1][0] if self.stack else ''), data))


def words(s):
    # English titles quoted in 「」 or “” stay in English; before the paths, one of which may run into the opening mark (gitlab.com「feat(bifrost/p2p): …, 0.7.60)
    s = re.sub(r'「[^」一-鿿]*」|“[^”一-鿿]*”', ' ', s)
    for rx in NOISE:
        s = rx.sub(' ', s)
    return LATIN.findall(s)


def data_names():
    """Words allowed on Chinese pages because the data writes them the same way in both languages: a word that
    appears in the data's Chinese text and in its English text (a product, a repository, a proposal name)."""
    names, zh_words, en_words = set(), set(), set()
    chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
    for c in chains:
        for s in [c['name'], c.get('ticker') or '', c['id'], *(c.get('aliases') or [])]:
            names.update(LATIN.findall(s))
        # its repositories: a patrol row links a release as "zebra 发布页" (12-17)
        for s in [(c.get('code') or {}).get('repo') or '', *((c.get('code') or {}).get('also') or [])]:
            names.update(LATIN.findall(s))
    # coins the method page lists as left out, by name and symbol
    for c in json.loads((ROOT / 'data/market_cap.json').read_text(encoding='utf-8'))['coins']:
        names.update(LATIN.findall(f"{c['name']} {c['symbol']}"))

    # privacy coins the privacy-coin page names as not checked (0.7.31)
    p = ROOT / 'data/privacy-coins.json'
    if p.exists():
        for n in json.loads(p.read_text(encoding='utf-8'))['not_checked']:
            names.update(LATIN.findall(n))

    # signature schemes submitted to NIST, by name
    p = ROOT / 'data/nist-signature-people.json'
    if p.exists():
        doc = json.loads(p.read_text(encoding='utf-8'))
        for a in doc['algorithms']:
            names.update(LATIN.findall(a['name']))
        # and the people on them, as NIST spells them (0.7.8: a designer's own page names them in its Chinese title and summary)
        for x in doc['people']:
            for n in [x['name'], *x.get('name_variants_in_nist_listing', [])]:
                names.update(LATIN.findall(n))

    def walk(o, key=''):
        if isinstance(o, dict):
            for k, v in o.items():
                walk(v, k)
        elif isinstance(o, list):
            for v in o:
                walk(v, key)
        elif isinstance(o, str) and key in ('publisher', 'auditor', 'who'):
            names.update(LATIN.findall(o))  # who published, audited or posted something: a name in any language
        elif isinstance(o, str):
            if key == 'zh' or key.endswith('_zh') or CJK.search(o):
                zh_words.update(words(o))
            else:
                en_words.update(LATIN.findall(o))
    for f in ('chains.json', 'steps.json', 'said.json', 'network.json', 'sources.json', 'source-notes.json', 'usage.json', 'release.json', 'projects.json',
              # the reference pages: NIST's signature submissions, official documents and their Chinese labels
              'nist-signature-people.json', 'nist-signature-labels.json', 'authority-timeline.json', 'authority-timeline-labels.json', 'authority-deadlines.json',
              'token-economics.json', 'token-economics-labels.json',
              # the attention page: events at the peaks and the cleaning note
              'attention/events.json', 'attention/flags.json', 'attention/summary.json'):
        p = ROOT / 'data' / f
        if p.exists():
            walk(json.loads(p.read_text(encoding='utf-8')))
    return names | (zh_words & en_words)


_OG = {}


def og_jobs(site):
    """The cards the build named and scripts/og_cards.py has still to draw (og/jobs.json, removed once they are drawn)."""
    if site not in _OG:
        f = site / 'og' / 'jobs.json'
        _OG[site] = {j['file'] for j in json.loads(f.read_text(encoding='utf-8'))['jobs']} if f.is_file() else set()
    return _OG[site]


def share_errors(rel, lang, sh, site):
    """A page's share card: an image of its own language that exists in the site, the same image for X, its locale."""
    if not any(k in sh for k in ('og:title', 'og:image', 'twitter:image')):
        return []  # not a page meant to be shared (badge gallery, verification file)
    out = []
    if not sh.get('lang', '').lower().startswith(lang):
        out.append(f'{rel}: <html lang="{sh.get("lang")}"> on a {lang} page')
    if 'og:image' not in sh:
        return out + [f'{rel}: og:title but no og:image']
    img = sh.get('og:image', '')
    if sh.get('twitter:image') != img:
        out.append(f'{rel}: twitter:image {sh.get("twitter:image")} is not og:image {img}')
    if not SHARE_IMAGE[lang].search(img):
        out.append(f'{rel}: share image {img} is not the {lang} card')
    m = re.search(r'/post-quantum-blockchains/(.+)$', img)
    if not m or not ((site / m.group(1)).exists() or m.group(1) in og_jobs(site)):  # cards are drawn after the build (og_cards.py)
        out.append(f'{rel}: share image {img} is not in the site')
    if sh.get('og:locale') != SHARE_LOCALE[lang]:
        out.append(f'{rel}: og:locale {sh.get("og:locale")} on a {lang} page')
    # the alternative text says what the share image says (2026-12-16 design): plain words, no stage numbers, no date of ours
    alt = sh.get('og:image:alt', '')
    if not alt:
        out.append(f'{rel}: no og:image:alt')
    elif '/chains/' in '/' + rel and re.search(r'\bstage \d|阶段 ?\d|\d{4}-\d{2}-\d{2}', alt):
        out.append(f'{rel}: og:image:alt "{alt}" names a stage or a date the share image does not show')
    return out


MON = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec'
# a reader's date glued to a path or host character on either side: the formatter rewrote part of an address
GLUED = re.compile(rf'(?<=[A-Za-z_/.])\d{{1,2}} (?:{MON}) \d{{4}}|(?<![\d])\d{{1,2}} (?:{MON}) \d{{4}}(?=[A-Za-z_/]|-[A-Za-z0-9])')


def glued_dates(rel, page):
    """A date the page script formatted inside a web address or path (link labels, code, any visible text)."""
    text = re.sub(r'<(script|style)\b.*?</\1>', '', page, flags=re.S)
    text = re.sub(r'<[^>]+>', '\x00', text)
    return [f'{rel}: a date was rewritten inside an address: {m.group(0)!r} in {text[max(0, m.start() - 40):m.end() + 20].replace(chr(0), "")!r}'
            for m in GLUED.finditer(text)]


ISO_DAY = re.compile(r'(?<![\w/.-])\d{4}-\d{2}-\d{2}(?![\w/]|-\w)')
OPEN, CLOSE = '(（[「『“', ')）]」』”'
REVIEW_SKIP = {'script', 'style', 'pre', 'code', 'kbd', 'samp', 'svg', 'template', 'noscript', 'textarea'}
REVIEW_BLOCK = BLOCK | {'button', 'label', 'option', 'select'}


class Tree(HTMLParser):
    """The page as a tree (tag, attributes, children), for the checks that look at more than one piece of text."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = self.cur = {'tag': '', 'a': {}, 'kids': [], 'up': None}
    def handle_starttag(self, tag, attrs):
        n = {'tag': tag, 'a': dict(attrs), 'kids': [], 'up': self.cur}
        self.cur['kids'].append(n)
        if tag not in VOID:
            self.cur = n
    def handle_endtag(self, tag):
        x = self.cur
        while x['up'] is not None and x['tag'] != tag:
            x = x['up']
        if x['up'] is not None:
            self.cur = x['up']
    def handle_data(self, data):
        self.cur['kids'].append(data)


def _text(n):
    out = []
    def rec(x):
        for k in x['kids']:
            if isinstance(k, str):
                out.append(k)
            elif k['tag'] not in REVIEW_SKIP:
                rec(k)
    rec(n)
    return re.sub(r'\s+', ' ', ''.join(out)).strip()


def _open_mark(t):
    """The first bracket or quote of a text left open or closed without opening, or None."""
    st = []
    for ch in t:
        if ch in OPEN:
            st.append(ch)
        elif ch in CLOSE:
            if st and OPEN.index(st[-1]) == CLOSE.index(ch):
                st.pop()
            else:
                return ch
    return st[0] if st else None


EN_TEXT_LOCKS = [
    (re.compile(r'\b(judgements?|finalis(e|ed|es|ing|ation)|optimis(e|ed|es|ing|ation)|rumour\w*|labelled)\b', re.I), 'British spelling'),
    (re.compile(r'(?<![\w/.-])(ed25519|sr25519)(?![\w/-])'), 'key name in lower case (Ed25519, Sr25519)'),
    (re.compile(r'(?<![\w/.-])Secp256[kr]1(?![\w/-])'), 'key name with a capital (secp256k1, secp256r1)'),
    (re.compile(r'(?<![\w-])PQ (?=[a-z])'), 'the abbreviation "PQ" in running text (post-quantum)'),
]
ZH_TEXT_LOCKS = [(re.compile(r'破解比特币(?!的签名)'), '破解比特币 without 的签名')]

_RETIRED_ZH = None
def retired_zh():
    """Chinese names a chain no longer shows: its zh_aliases, unless some chain still uses the name for display."""
    global _RETIRED_ZH
    if _RETIRED_ZH is None:
        cs = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        shown = {c.get('zh_name') for c in cs}
        _RETIRED_ZH = sorted({a for c in cs for a in c.get('zh_aliases') or [] if a not in shown}, key=len, reverse=True)
    return _RETIRED_ZH


def review_locks(rel, zh, page):
    """The 12-10 bilingual review's page locks (see the module notes)."""
    t = Tree()
    t.feed(page)
    out, blocks, cur = [], [], []
    def walk(n, skip):
        for k in n['kids']:
            if isinstance(k, str):
                if not skip:
                    cur.append(k)
                    if k.strip() == 'same':
                        out.append(f'{rel}: the data marker "same" shows as text; the page says "Same source as above" / "同上"')
                    for rx, what in (ZH_TEXT_LOCKS if zh else EN_TEXT_LOCKS):
                        m = rx.search(k)
                        if m:
                            out.append(f'{rel}: {what}: {k.strip()[max(0, m.start() - 30):m.end() + 30]!r}')
                    if not zh and ISO_DAY.search(k):
                        out.append(f'{rel}: machine date on an English page: {k.strip()[:80]!r}')
                continue
            sk = skip or k['tag'] in REVIEW_SKIP
            if not sk and not zh:
                for at in ('title', 'aria-label'):
                    v = k['a'].get(at) or ''
                    if ISO_DAY.search(v):
                        out.append(f'{rel}: machine date in {at} on an English page: {v[:80]!r}')
            # a hidden copy and a visible copy of one label side by side (read as "Sort Sort", "排序排序")
            if not sk:
                sr, hid = set(), set()
                def near(x, depth):
                    for y in x['kids']:
                        if isinstance(y, str):
                            continue
                        if 'sr' in (y['a'].get('class') or '').split():
                            sr.add(_text(y))
                        elif y['a'].get('aria-hidden') == 'true':
                            hid.add(_text(y))
                        elif depth < 3:
                            near(y, depth + 1)
                near(k, 0)
                for lab in sorted((sr & hid) - {''}):
                    out.append(f'{rel}: the label "{lab}" is said twice in one control (a hidden copy beside the visible one)')
            block = k['tag'] in REVIEW_BLOCK
            if block:
                blocks.append(''.join(cur)); cur.clear()
            walk(k, sk)
            if block:
                blocks.append(''.join(cur)); cur.clear()
    walk(t.root, False)
    blocks.append(''.join(cur))
    for b in blocks:
        b = re.sub(r'\s+', ' ', b).strip()
        ch = b and _open_mark(b)
        if ch:
            out.append(f'{rel}: "{ch}" left unmatched in {b[:100]!r} (a text cut inside a bracket or quote?)')
        if zh:
            for nm in retired_zh():
                if nm in b:
                    out.append(f'{rel}: retired Chinese name {nm!r} in the text (the page shows the English name; the old one is a search term only): {b[:80]!r}')
    return list(dict.fromkeys(out))


def without(text, names):
    for n in names:
        text = text.replace(n, ' ')
    return text


def check(site):
    """Every page, in page order. The 2,100 pages are read by four processes (5 seconds instead of 14)."""
    pages = sorted(site.rglob('*.html'))
    if len(pages) < 200:
        return check_pages(site, pages)
    n = len(pages) // 16 + 1
    with ProcessPoolExecutor(4) as ex:
        return [e for part in ex.map(check_pages, [site] * 16, [pages[i:i + n] for i in range(0, 16 * n, n)]) for e in part]


def check_pages(site, pages):
    allowed = (ALLOWED | data_names()) - NOT_NAMES
    # a coin's or a NIST submission's whole name may hold such a word ("Ape and Pepe", "EHTv3 and EHTv4")
    whole = [c['name'] for c in json.loads((ROOT / 'data/market_cap.json').read_text(encoding='utf-8'))['coins']]
    whole += [a['name'] for a in json.loads((ROOT / 'data/nist-signature-people.json').read_text(encoding='utf-8'))['algorithms']]
    whole = [n for n in whole if NOT_NAMES & set(LATIN.findall(n))]
    errors = []
    for p in pages:
        rel = p.relative_to(site).as_posix()
        zh = rel.startswith('zh/')
        r = Reader('zh' if zh else 'en')
        # a <wbr> (a place a long web address may break, 0.7.8) is no character: the text reads on across it, as on screen
        page = re.sub(r'<wbr\s*/?>', '', p.read_text(encoding='utf-8'))
        r.feed(page)
        errors += glued_dates(rel, page)
        errors += review_locks(rel, zh, page)
        seen = set()
        errors += share_errors(rel, 'zh' if zh else 'en', r.share, site)
        if zh:
            errors += [f'{rel}: half-width space after Chinese punctuation: {g[:80]}' for g in dict.fromkeys(r.gaps)]
        for where, text in r.out:
            if zh:
                if where == 'a' and not CJK.search(text):
                    continue  # a link whose whole text is a name, a path or a title in its own language
                bad = sorted({w for w in words(without(text, whole)) if w not in allowed and not any(ch.isdigit() for ch in w)})
                for w in bad:
                    if (w, text) not in seen:
                        seen.add((w, text))
                        errors.append(f'{rel}: "{w}" in <{where}> {text.strip()[:120]}')
            elif CJK.search(text):
                errors.append(f'{rel}: Chinese in <{where}> {text.strip()[:120]}')
    return errors


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--site', default=str(ROOT / '_site'))
    site = Path(ap.parse_args().site)
    if not any(site.rglob('*.html')):
        sys.exit(f'no pages in {site}; build the website first')
    errors = check(site)
    pages = sum(1 for _ in site.rglob('*.html'))
    if errors:
        print('\n'.join(errors[:200]))
        sys.exit(f'{len(errors)} problems with words in the wrong language or spacing on {pages} pages (first 200 above)')
    print(f'{pages} pages read in one language each')


if __name__ == '__main__':
    main()
