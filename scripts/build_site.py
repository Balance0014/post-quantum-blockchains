#!/usr/bin/env python3
"""Build the GitHub Pages site from data/ into _site/.

Reads data/chains.json (stages and milestones, edited by people), data/network.json (written by
scripts/patrol.py), data/market_cap.json (written by scripts/rank.py), data/projects.json and
data/sources.json (sources for the listed projects) and data/changes/*.json (patrol issues).

Every page is written in English and Chinese. scripts/site/app.js renders the content; this script
runs it once in Node (scripts/site/prerender.js) so the HTML is complete before any JavaScript runs.

Usage: python3 scripts/build_site.py [--out _site] [--base /post-quantum-blockchains/]
"""
import argparse
import base64
import calendar
import embeds
import share as S
import shrink_archive as SA
import og_published as OGP
import schema_check
import listing as LST
import rules
import answer as ANS
import sigline as SGL
import signed_by as SB
import sig_scatter as SIG
import page_dates as PD
from rank import TOP_N
import csv
import io
import hashlib
import unicodedata
import html
from html.parser import HTMLParser
import itertools
import json
import re
import shutil
import statistics
import subprocess
import sys
import tempfile
from datetime import date, datetime, timedelta
import xcount as XC
import proves as PV
import said as SAID
import covers as CV
import parts as PARTS
import steps as STEPS
import again as AGAIN
from usage import WEEKLY
from stale import LATE
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE_SRC = ROOT / 'scripts' / 'site'
ICONS = SITE_SRC / 'icons'  # each project's own mark, 64 px; data/icons.json records the file each was copied from
# Reference data with pages of their own; a page and its links appear only once its file is in data/ (tests pass fixtures)
EXTRA = {'people': 'data/nist-signature-people.json', 'timeline': 'data/authority-timeline.json', 'econ': 'data/token-economics.json'}
EXTRA_LABELS = {'people': 'data/nist-signature-labels.json', 'timeline': 'data/authority-timeline-labels.json',
                'econ': 'data/token-economics-labels.json'}
REPO = 'https://github.com/Balance0014/post-quantum-blockchains'
# Cloudflare Web Analytics (no cookies, no personal identifiers; the token is public by design and sits in every page).
WORDS = (Path(__file__).parent / 'site' / 'words.html').read_text(encoding='utf-8').strip()  # Chinese pages only
# Added only with --analytics, which .github/workflows/pages.yml passes. A future Content-Security-Policy must allow
# static.cloudflareinsights.com (script) and cloudflareinsights.com (beacon requests).
CF_BEACON = ("<!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' "
             "data-cf-beacon='{\"token\": \"864a6a5a690f49be899d62178ee9ff52\"}'></script><!-- End Cloudflare Web Analytics -->")
ORIGIN = 'https://balance0014.github.io'


# 0.7.31: the only page that talks to other sites. When the reader presses Check on /quantum-address-check/, their browser sends the
# address to these public endpoints (scripts/site/address.js: which, when and why; docs/address-check.md: their terms). Its policy
# allows exactly them; every other page keeps connect-src 'self'. tests/test_address_check.py: the two lists are the same.
TOOL_HOSTS = {'address': ('https://mempool.space', 'https://blockstream.info',
                          'https://ethereum-rpc.publicnode.com', 'https://eth.api.pocket.network',
                          'https://bsc-rpc.publicnode.com', 'https://base-rpc.publicnode.com', 'https://arbitrum-one-rpc.publicnode.com',
                          'https://polygon-bor-rpc.publicnode.com', 'https://optimism-rpc.publicnode.com', 'https://avalanche-c-chain-rpc.publicnode.com',
                          # 0.7.41: the other chains
                          'https://litecoinspace.org', 'https://api.trongrid.io', 'https://tron-rpc.publicnode.com', 'https://api.mainnet.aptoslabs.com', 'https://aptos-rest.publicnode.com',
                          'https://sochain.com', 'https://xrplcluster.com', 'https://toncenter.com', 'https://api.tzkt.io', 'https://chainz.cryptoid.info', 'https://dash-rpc.publicnode.com',
                          'https://cosmos-rest.publicnode.com', 'https://mainnet-idx.4160.nodely.dev', 'https://near.api.pocket.network')}


def csp_meta(page, analytics, connect=()):
    """A <meta> Content-Security-Policy for one built page: it allows exactly what the page loads. Own files; the two Google Fonts
    hosts (the images drawn in the browser: cards.js); inline styles (the first screen's rules, and style="" values the pages set); the page's own inline scripts and inline
    event handlers, each by its SHA-256 hash, so no other inline script can run; and, with --analytics, the Cloudflare Web
    Analytics script and its beacon address. (A meta policy cannot set frame-ancestors; GitHub Pages sends no headers.)"""
    def h(text):
        return "'sha256-" + base64.b64encode(hashlib.sha256(text.encode('utf-8')).digest()).decode() + "'"
    blocks = [m.group(2) for m in re.finditer(r'<script(?![^>]*\bsrc=)([^>]*)>(.*?)</script>', page, re.S) if 'ld+json' not in m.group(1)]
    attrs = [html.unescape(m.group(1)) for m in re.finditer(r'\son(?:load|error|click|change|input|submit)="([^"]*)"', page)]
    scripts = ["'self'", "'unsafe-hashes'" if attrs else '', *sorted({h(b) for b in blocks} | {h(a) for a in attrs}),
               'https://static.cloudflareinsights.com' if analytics else '']
    rules = [("default-src", "'none'"), ("script-src", ' '.join(x for x in scripts if x)),
             ("style-src", "'self' 'unsafe-inline' https://fonts.googleapis.com"), ("font-src", "'self' https://fonts.gstatic.com"),
             ("img-src", "'self' data: blob:"), ("frame-src", "'self'"), ("connect-src", ' '.join(["'self'", *(['https://cloudflareinsights.com'] if analytics else []), *connect])),
             ("manifest-src", "'self'"), ("base-uri", "'self'"), ("form-action", "'self'"), ("object-src", "'none'")]
    return '<meta http-equiv="Content-Security-Policy" content="' + '; '.join(f'{k} {v}' for k, v in rules) + '">'


def add_csp(page, analytics, connect=()):
    return page.replace('<meta charset="utf-8">', '<meta charset="utf-8">' + csp_meta(page, analytics, connect), 1)


# 0.7.44: the three fonts are files of the site, named in the page itself. As a stylesheet of Google's that came after the first paint they
# made an iPhone draw the page, take every word away for 0.1 to 0.2 s and draw it again (measured on video in WebKit; Chromium and Firefox did
# not). "optional": a font that is not there at once is left for the next page, so no text moves. The ranges are those of Google's own cut,
# less the dagger (U+2020): it stands on most pages, and for that one mark a phone fetched the 85 KB of latin-ext before its first paint.
FONT_DIR = ROOT / 'scripts' / 'site' / 'fonts'
FONT_FACES = [('Inter', 'Inter', '400 600'), ('JetBrains Mono', 'JetBrainsMono', '500 600'), ('Space Grotesk', 'SpaceGrotesk', '500 600')]
FONT_RANGES = {'latin': 'U+0-FF,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+304,U+308,U+329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
               'latin-ext': 'U+100-2BA,U+2BD-2C5,U+2C7-2CC,U+2CE-2D7,U+2DD-2FF,U+304,U+308,U+329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF'}


def font_files():
    """{the name a font has on the site: its bytes}. The name changes with the bytes, so the service worker can keep a font for good (sw.js)."""
    return {f'{p.stem}.{hashlib.sha256(p.read_bytes()).hexdigest()[:8]}.woff2': p.read_bytes() for p in sorted(FONT_DIR.glob('*.woff2'))}


FONT_JS = 'try{var f=document.getElementById("ff");if(localStorage.getItem("pq-ff")===f.getAttribute("data-h"))f.media="all"}catch(e){}'


def font_css(base):
    names = {n.split('.')[0]: n for n in font_files()}
    h = hashlib.sha256(''.join(names.values()).encode()).hexdigest()[:8]
    # 0.7.45: named, and left alone until this browser has them: a first visit draws at once with the letters of its own system, app.js fetches the
    # fonts when the page has loaded, and the next page has them from its first frame. Named outright they stood in the queue before the first paint
    # (Lighthouse, phone: 1.1 s became 2.1 to 2.7 s); no page changes its letters while it is open.
    return f'<style id="ff" media="not all" data-h="{h}">' + ''.join(f"@font-face{{font-family:'{fam}';font-weight:{w};font-display:optional;src:url({base}assets/fonts/{names[f'{f}-{r}']}) format('woff2');unicode-range:{u}}}"
                               for r, u in reversed(FONT_RANGES.items()) for fam, f, w in FONT_FACES) + '</style><script>' + FONT_JS + '</script>'


PUBLIC_BASE = '/post-quantum-blockchains/'  # where the public site is served; data files link to the site at ORIGIN + PUBLIC_BASE

CHIPS = {
    'fips204': {'tone': 'std', 'en': 'ML-DSA · NIST FIPS 204', 'zh': 'ML-DSA · NIST 标准 FIPS 204'},
    'fips205': {'tone': 'std', 'en': 'SLH-DSA · NIST FIPS 205', 'zh': 'SLH-DSA · NIST 标准 FIPS 205'},
    'falcon': {'tone': 'std', 'en': 'Falcon · NIST-selected (FIPS 206 in development)', 'zh': 'Falcon · NIST 选定（FIPS 206 制定中）'},
    'xmss': {'tone': 'std', 'en': 'XMSS · IETF RFC 8391, NIST SP 800-208', 'zh': 'XMSS · IETF 标准 RFC 8391、NIST SP 800-208'},
    'family': {'tone': 'fam', 'en': 'Pre-standard version', 'zh': '标准前版本'},
    'sphincs': {'tone': 'fam', 'en': 'SPHINCS+ · basis of SLH-DSA', 'zh': 'SPHINCS+ · SLH-DSA 的前身'},
    'wots': {'tone': 'warn', 'en': 'A component of XMSS (RFC 8391); not approved on its own in NIST SP 800-208', 'zh': 'XMSS 的组成部分（RFC 8391），单独使用不在 NIST SP 800-208 之内'},
    'nonstd': {'tone': 'warn', 'en': 'Non-standard parameters', 'zh': '非标准参数'},  # the data key of a published scheme used with a parameter set outside its standard
    'custom': {'tone': 'warn', 'en': 'Custom scheme', 'zh': '自研方案'},
    'broken': {'tone': 'warn', 'en': 'Old parameters broken', 'zh': '旧参数已被攻破'},
    'none': {'tone': 'fam', 'en': 'No post-quantum signature scheme yet', 'zh': '尚无抗量子签名方案'},
}

# Algorithm families for the home page filter, from the algorithm labels (and the algorithm text for 'family' labels).
FAMILIES = ('mldsa', 'falcon', 'slhdsa', 'hash', 'other', 'none')


# Search words per algorithm family, the same as FAM_WORDS in scripts/site/app.js (older names: Dilithium, SPHINCS+, FN-DSA).
FAM_WORDS = {'mldsa': 'ml-dsa dilithium', 'falcon': 'falcon fn-dsa', 'slhdsa': 'slh-dsa sphincs', 'hash': 'hash xmss wots winternitz', 'other': '', 'none': ''}

# The one chain search for every box (scripts/site/search.js): in front of app.js, and inlined in the 404 page.
SEARCH_JS = (Path(__file__).resolve().parent / 'site' / 'search.js').read_text(encoding='utf-8')
# A stylesheet or script that fails to load: asked again once, then one line with a reload link (scripts/site/fail.js), in every page's head
FAIL_JS = (Path(__file__).resolve().parent / 'site' / 'fail.js').read_text(encoding='utf-8')
FAIL_JS = re.sub(r'/\*.*?\*/\s*', '', FAIL_JS, count=1, flags=re.S)

# A page that breaks for a reader: which page and which kind of error, counted under _/err/ (scripts/site/err.js), in front of it
ERR_JS = re.sub(r'/\*.*?\*/\s*', '', (Path(__file__).resolve().parent / 'site' / 'err.js').read_text(encoding='utf-8'), flags=re.S)
# Its marker page takes "<kind>/<page>" from behind the # into its own path, and names only its own host as the referrer (a full one
# could hold a ?query in a browser without iframe.referrerPolicy, and none at all would count as a visit), before the counting script reads both
ERR_MARKER = (r'<script>(function(){var m=/^#([a-z-]+\/[\w.\/-]*)$/.exec(location.hash);history.replaceState(null,"",location.pathname+(m?m[1]:""));'
              'Object.defineProperty(document,"referrer",{value:location.origin+"/"})})()</script>')


def fail_script(texts, base, page):
    """The inline script that defines pqN (err.js) and pqE (fail.js). texts: [line, link text], or a JS expression choosing one when a
    page holds both languages; page: the page's own path under base, all that an error count says about it. None on the page where an
    address is typed: it says "This page keeps nothing", so the counter is not on it at all."""
    count = 'window.pqP=' + json.dumps([base, page]) + ';' + ERR_JS if page else 'window.pqN=function(){};'
    return '<script>window.pqT=' + texts + ';' + re.sub(r'\s*\n\s*', '', count + FAIL_JS) + '</script>'

# 0.7.41: a tap on a menu line in iPhone Safari can send one more click first, on <html> at (-1,-1), and every "press elsewhere closes
# it" heard it: the menu shut and the real press landed on the page under it. That click is nobody's press. It is stopped on the
# window, ahead of every listener on the page or in it; this one rule stands in every page's head, the 404 page's too
STRAY_JS = '<script>addEventListener("click",function(e){if(e.target===document.documentElement&&e.clientX<0&&e.clientY<0)e.stopImmediatePropagation()},true)</script>'
# The words of every share image and share text (scripts/site/say.js, PQSay): in front of app.js too.
NEWS_JS = (Path(__file__).resolve().parent / 'site' / 'news.js').read_text(encoding='utf-8')
SAY_JS = (Path(__file__).resolve().parent / 'site' / 'say.js').read_text(encoding='utf-8')

def search_hay(v):
    """A chain's algorithm text and labels as PQSearch.find reads them (hayText in app.js): what the text says in each language, then a label each."""
    return '|'.join([v['algo'].get('en', ''), v['algo'].get('zh', ''), *[f"{CHIPS[k]['en']} {CHIPS[k]['zh']}" for k in v['chips']],
                     *[FAM_WORDS.get(f, '') for f in v['fam']], *[SIG_FAM_WORDS.get(f, '') for f in v['sfam']], *[n['scheme'] for n in v['nist'] if n['scheme']]])


def search_tokens(data, mrank):
    """(rows, reasons) of the coins that are not chains, for PQSearch.find: the data's not_listed, then scripts/site/token-names.json
    (their other names, and tokens outside that list whose symbol is one letter from a chain's: WBTC, MANA)."""
    names = json.loads((Path(__file__).resolve().parent / 'site' / 'token-names.json').read_text(encoding='utf-8'))
    why = {k: [v['en'], v['zh']] for k, v in {**data['not_listed_reasons'], **names['reasons']}.items()}
    rows, reasons = [], []

    def add(en, zh, sy, reason, note, also):
        if why[reason] not in reasons:
            reasons.append(why[reason])
        row = [en, zh if zh != en else '', sy, reasons.index(why[reason]), note or 0, also]
        while len(row) > 4 and not row[-1]:
            row.pop()
        rows.append(row)

    for x in sorted(data.get('not_listed', []), key=lambda x: mrank.get(x['coingecko_id']) or 9999):
        note = [x['note']['en'], x['note']['zh']] if x['reason'] == 'no_public_network' and x.get('note') else 0
        # an English page does not write a Chinese ticker; the name still finds it
        add(x.get('name_en') or x['name'], x['name'], '' if CJK.search(x['symbol']) else x['symbol'], x['reason'], note, names['names'].get(x['coingecko_id'], []))
    for reason, more in names['more'].items():
        for en, zh, sy, *also in more:
            add(en, zh, sy, reason, 0, also)
    return rows, reasons


# The 404 page's search, without app.js: PQSearch.find and .suggest as on every page, plus PQ_WORDS as in scripts/site/app.js.
# C: the chains (as PQSearch reads them, h the algorithm text); X: texts by language; B: the base path.
THEME_LAB = {'en': ['Switch to light mode', 'Switch to dark mode'], 'zh': ['切换到浅色模式', '切换到深色模式']}  # theme_to_light / theme_to_dark in app.js

BAR = {'dark': '#0d0c13', 'light': '#f2f2f7'}  # the browser bar's colour on the page for a wrong address, first paint and switch
NF_CHROME_JS = r"""(function(){var T=$T[document.documentElement.lang==="zh-Hans"?"zh":"en"],d=document.documentElement,
cl=function(x){document.querySelectorAll(".ng-b[aria-expanded='true']").forEach(function(b){if(b!==x){b.setAttribute("aria-expanded","false");document.getElementById(b.getAttribute("aria-controls")).hidden=true}})};
document.addEventListener("click",function(e){var b=e.target.closest(".ng-b");if(b){var o=b.getAttribute("aria-expanded")==="true";cl(b);b.setAttribute("aria-expanded",String(!o));document.getElementById(b.getAttribute("aria-controls")).hidden=o;return}
if(!e.target.closest(".ng"))cl();var m=e.target.closest(".mf-b");if(m)m.setAttribute("aria-expanded",String(m.closest(".mf").classList.toggle("open")));
var t=e.target.closest("#theme");if(t){var n=d.getAttribute("data-theme")==="light"?"dark":"light";d.setAttribute("data-theme",n);try{localStorage.setItem("pq-theme",n)}catch(x){}var c=document.querySelector('meta[name="color-scheme"]'),m=document.querySelector('meta[name="theme-color"]');if(c)c.content=n;if(m){var w=m.cloneNode();w.content=$B[n];m.replaceWith(w)}sync()}});
document.addEventListener("keydown",function(e){if(e.key==="Escape"){var b=document.querySelector(".ng-b[aria-expanded='true']");if(b){cl();b.focus()}}});
function sync(){var b=document.getElementById("theme"),l=T[d.getAttribute("data-theme")==="light"?1:0];if(b){b.setAttribute("aria-label",l);b.title=l}}sync();
var s=document.createElement("span");s.setAttribute("aria-hidden","true");s.style.cssText="position:absolute;visibility:hidden;font:10px/1 sans-serif;left:0;top:0";s.textContent="x";document.body.appendChild(s);
function big(){var h=s.getBoundingClientRect().height;d.classList.toggle("bt",h>14||parseFloat(getComputedStyle(d).fontSize)>=24);d.classList.toggle("bx",h>12)}big();addEventListener("resize",big)})()"""
NF_JS = r"""
var zh=location.pathname.indexOf(B+"zh/")===0,T=X[zh?"zh":"en"],home=B+(zh?"zh/":"");
var norm=PQSearch.norm,find=function(q){return PQSearch.find(C,q,{lang:zh?"zh":"en",hay:function(c){return c.h},tokens:K})};
function suggest(q){return PQSearch.suggest(C,q)}
var PQ=/抗量子|量子|原生|quantum|post[- ]?quantum|^\s*pq\s*$|pqc|native/i;
function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
function dym(r,list){if(!list.length)return;var s=el("span","dym",T.nf_dym);list.forEach(function(c){s.appendChild(document.createTextNode(" "));
var nm=zh?c.zh_name||c.name:c.name,a=el("a","chl"),m=el(c.icon?"img":"span",c.icon?"cic":"cic nic");a.href=home+"chains/"+c.id+"/";
if(c.icon){m.src=B+"assets/icons/"+c.id+".png";m.alt="";m.width=m.height=16}else{m.dataset.l=c.name.charAt(0).toUpperCase();m.setAttribute("aria-hidden","true")}m.style.setProperty("--sz","16px");
a.appendChild(m);a.appendChild(el("span",null,nm));if(c.ticker&&c.ticker.toUpperCase()!==nm.toUpperCase())a.appendChild(el("span","mono",c.ticker));s.appendChild(a)});r.appendChild(s)}
document.querySelectorAll(".nf-q").forEach(function(f){var i=f.querySelector("input"),r=f.parentNode.querySelector(".nf-r");
var w=decodeURIComponent(location.pathname).split("/").filter(Boolean).pop()||"";w=w.replace(/\.html?$/,"").replace(/[-_]+/g," ").slice(0,40);
/* a mistyped chain address: offer the closest chain names straight away (C8: by name or ticker only, never a loose match on the text, so "not a chain" suggests nothing).
With none, the box stays empty: "/en/" is no chain, and what was typed after a leftover "nothing" found nothing */
var at=find(w),near=at.exact?at.hits.filter(function(h){return h.tier<2}).slice(0,3).map(function(h){return h.c}):at.token?[]:suggest(w);
if(near.length&&!/^(chains|zh|method|\d+)$/.test(w)){i.value=w;dym(r,near)}
/* the first press in the box selects what is in it, so typing replaces it */
var fresh=1,late=0,all=function(){clearTimeout(late);late=0;i.select()};i.addEventListener("focus",function(){fresh=1;i.select()});i.addEventListener("click",function(){if(fresh)late=setTimeout(all,0);fresh=0}); /* after the press is over: Safari puts the caret back at its end */
/* a key pressed before that has run (a slow phone) selects first; later, it would have replaced the first letters typed */
i.addEventListener("keydown",function(){if(late)all()});
f.addEventListener("submit",function(e){e.preventDefault();var q=i.value.trim(),n=norm(q);r.textContent="";
if(PQSearch.isAddr(q)){r.appendChild(el("b",null,T.nf_addr));r.appendChild(document.createTextNode(" "));var ad=el("a",null,T.ac_go+"\u00a0→");ad.href=home+"quantum-address-check/";r.appendChild(ad);return}
if(!n){location.href=home+"#chains";return}
var res=find(q);if(res.go){location.href=home+"chains/"+res.go.id+"/";return}
if(res.hits.length&&!res.token){location.href=home+"#chains?q="+encodeURIComponent(q.slice(0,80));return}
function rules(){var a=el("a","nf-rules",T.nf_rules+"\u00a0→");a.href=home+"listing/";r.appendChild(document.createTextNode(" "));r.appendChild(a)}
if(res.token){var tt=res.token,w4=tt[4],nm=zh&&tt[1]?tt[1]:tt[0],sy=tt[2]?(zh?"（"+tt[2]+"）":" ("+tt[2]+")"):(zh&&/[A-Za-z0-9]$/.test(nm)?" ":"");
r.appendChild(el("b",null,(w4?T.nf_closed.replace("{note}",w4[zh?1:0]):T.nf_token.replace("{r}",zh?R[tt[3]][1]:R[tt[3]][0].charAt(0).toLowerCase()+R[tt[3]][0].slice(1))).replace("{n}",nm).replace("{s}",sy)))}
else{var idea=PQ.test(q);r.appendChild(el("b",null,(idea?T.nf_none:T.nf_no).replace("{q}",q.slice(0,40))));r.appendChild(document.createTextNode(" "));
if(idea){var s=el("span","dym"),a=el("a",null,T.nf_native+"\u00a0→");a.href=home+"#chains?cat=native";s.appendChild(a);r.appendChild(s)}else{dym(r,suggest(q));r.appendChild(document.createTextNode(" "+T.nf_why));rules()}
r.appendChild(document.createTextNode(" "+T.nf_hint))}
/* tokens on another chain follow that chain */
var tk=el("span","tok"),U=["tron","ethereum","bnb-chain","solana"];T.nf_tok.forEach(function(w,i){if(i%2){var a=el("a",null,w);a.href=home+"chains/"+U[(i-1)/2]+"/";tk.appendChild(a)}
else tk.appendChild(document.createTextNode(w))});r.appendChild(tk);if(res.token)rules()})})
"""


def families(c):
    chips, text = set(c['algo_chips']), (c['algo'].get('en') or '').lower()
    f = set()
    if 'fips204' in chips:
        f.add('mldsa')
    if 'falcon' in chips:
        f.add('falcon')
    if chips & {'fips205', 'sphincs'}:
        f.add('slhdsa')
    if chips & {'xmss', 'wots'}:
        f.add('hash')
    if 'custom' in chips:
        f.add('other')
    if 'nonstd' in chips:  # outside a standard, but of a known family when the text names one
        f.add('slhdsa' if any(w in text for w in ('slh-dsa', 'sphincs')) else
              'hash' if any(w in text for w in ('xmss', 'wots', 'winternitz')) else 'other')
    if 'family' in chips:
        for k, words in (('mldsa', ('dilithium', 'ml-dsa')), ('falcon', ('falcon',)), ('slhdsa', ('sphincs', 'slh-dsa'))):
            if any(w in text for w in words):
                f.add(k)
    if 'none' in chips:
        f.add('none')
    return [k for k in FAMILIES if k in f] or ['other']


# Standard status is given per scheme, not per chain: a chain that names ML-DSA and Falcon gets one label for each.
# 'var' marks a variant or pre-standard version of a NIST scheme whose version no outside body has reviewed. Publicly
# keys made before an upgrade on parameters that were later publicly broken, which nodes still verify so the coins can move,
# are a separate flag (the 'broken' label), not a standard status.
# One status vocabulary for the whole site (rows, chain pages, chips, map, exports, filter): NIST's track for the scheme as used.
# std FIPS 204/205 · sel FN-DSA, FIPS 206 in development · hash SP 800-208 (LMS, XMSS) · round3 additional-signatures candidate ·
# dropped not selected (Rainbow, 2022) · var a variant, or a published scheme with non-standard parameters · custom own design · none.
STATUSES = ('std', 'sel', 'hash', 'round3', 'dropped', 'var', 'custom', 'none')
SCHEME_NAMES = {'mldsa': 'ML-DSA', 'falcon': 'Falcon', 'slhdsa': 'SLH-DSA', 'xmss': 'XMSS', 'wots': 'WOTS+',
                'rainbow': 'Rainbow', 'uov': 'UOV', 'sqisign': 'SQIsign', 'other': None, 'none': None}


def schemes(c):
    """[(scheme, status)], what the chain uses first: a default scheme, then one holders choose, and one that is only checked by contracts,
    on a testnet, in code or proposed after them (0.7.30: the home table led Aptos with ML-DSA, which is off there; its accounts use SLH-DSA).
    Every tag, list and export reads this order; scheme_roles gives the words for the ones not in use."""
    roles = scheme_best_roles(c)
    return sorted(_schemes(c), key=lambda x: ROLE_ORDER[roles.get(x[0]) or ('selectable' if c['stage'] >= 4 else 'proposed')])


def _schemes(c):
    """[(scheme, status)] in a fixed order of the schemes a chain names."""
    chips, text = set(c['algo_chips']), (c['algo'].get('en') or '').lower()
    out = []
    add = lambda k, st: out.append((k, st)) if (k, st) not in out else None
    variant = 'variant' in text or "project's own" in text
    if 'fips204' in chips:
        add('mldsa', 'std')
    if 'falcon' in chips:
        add('falcon', 'var' if 'falcon' in text and variant and 'family' not in chips else 'sel')
    if 'fips205' in chips:
        add('slhdsa', 'std')
    if 'sphincs' in chips:
        add('slhdsa', 'var')  # SPHINCS+ is the version before FIPS 205
    if 'family' in chips:
        for k, words in (('mldsa', ('dilithium',)), ('falcon', ('falcon',)), ('slhdsa', ('sphincs',))):
            if any(w in text for w in words):
                out[:] = [x for x in out if x[0] != k]
                add(k, 'var')
    if 'nonstd' in chips:
        if any(w in text for w in ('slh-dsa', 'sphincs')):
            add('slhdsa', 'var')
        elif any(w in text for w in ('xmss', 'wots', 'winternitz')):
            add('xmss', 'var')
        elif 'rainbow' in text or 'uov' in text:  # Raqcoin: each named scheme on its own track
            if 'rainbow' in text:
                add('rainbow', 'dropped')  # a NIST round 3 finalist, not selected in 2022
            if 'uov' in text:
                add('uov', 'var')  # UOV with non-standard parameters (UOV itself is a round 3 candidate)
        else:
            add('other', 'var')
    if 'xmss' in chips:
        add('xmss', 'hash')
    if 'wots' in chips:
        add('wots', 'var')  # a component of XMSS; on its own or in another tree no NIST standard covers it
    if 'uov' in text and 'nonstd' not in chips:  # a chain that proposes or tests UOV with the round 3 parameters (XRP Ledger alphanet)
        add('uov', 'round3')
    if 'sqisign' in text:  # the same call's isogeny candidate (Neo's merged verifiers)
        add('sqisign', 'round3')
    if 'custom' in chips:
        add('other', 'custom')
    if not out:
        add('none', 'none')
    return out


# The algorithm map sorts each scheme into NIST's mathematical family and colors it by its NIST status (the
# NIST record as of 2026-11-28: FIPS 204 and 205 final since 2024-08-13; FN-DSA selected, FIPS 206 in development;
# SP 800-208 final since 2020-10-29 for LMS and XMSS; the additional-signature call in round 3 since 2026-05-14).
# A variant keeps the status of the scheme it varies, with a mark that NIST has not reviewed this version.
NIST_FAMILIES = ('lattice', 'hash', 'multivariate', 'code', 'isogeny', 'mpcith', 'symmetric')
NIST_STATUS = ('fips', 'draft', 'sp800208', 'round3', 'dropped', 'broken', 'notnist')
OWN_FAMILY = (('multivariate', ('multivariate', 'rainbow', 'uov')), ('lattice', ('lattice', 'ringct', 'dilithium', 'falcon')),
              ('hash', ('hash', 'poseidon', 'stark', 'preimage', 'wots', 'xmss', 'sphincs')))


LIVE_ROLES = ('default', 'selectable', 'validators')  # a signature set's roles that mean it is in use on mainnet (proposed, testnet, experimental, verify, legacy do not)


LIVE_STATUS = re.compile(r'(?:Live|Mainnet running)\b')  # how a timeline row's status says that the event has happened
SET_KEY = (('ml-dsa', 'mldsa'), ('dilithium', 'mldsa'), ('falcon', 'falcon'), ('slh-dsa', 'slhdsa'), ('sphincs', 'slhdsa'), ('xmss', 'xmss'), ('wots', 'wots'), ('winternitz', 'wots'),
           ('rainbow', 'rainbow'), ('uov', 'uov'), ('sqisign', 'sqisign'))
ROLE_ORDER = {'default': 0, 'selectable': 1, 'validators': 2, 'verify': 3, 'testnet': 4, 'dedicated_testnet': 4, 'experimental': 5, 'proposed': 6, 'scheduled': 6, 'legacy': 7}


def scheme_best_roles(c):
    """{scheme key: the role nearest to use among the chain's signature sets of that scheme}; a scheme without a set is absent."""
    got = {}
    for s in c.get('sig_sets') or []:
        k = next((key for w, key in SET_KEY if w in s['scheme'].lower()), None)
        if k and (k not in got or ROLE_ORDER[s['role']] < ROLE_ORDER[got[k]]):
            got[k] = s['role']
    return got


def scheme_roles(c):
    """{scheme key: role} for each scheme of a chain that is not in use on mainnet ('testnet', 'proposed', 'experimental', 'verify', ...): its tag
    says so, on the home table and the chain page alike. A scheme in use on mainnet is absent. Below stage 3, a chain whose schemes are all
    proposals gets none here: one "Proposed" tag says it for all of them (proposedChip in app.js)."""
    best = scheme_best_roles(c)
    if c['stage'] >= 4:
        return {k: r for k, r in best.items() if r not in LIVE_ROLES} if live_families(c) else {}
    if c['stage'] < 3 and (c.get('status_note') or all(r == 'proposed' for r in best.values())):  # a chain's own status note says it instead
        return {}
    return {k: best.get(k, 'proposed') for k, _ in _schemes(c) if k != 'none'}


def live_families(c):
    """The families of the chain's signature sets in use on mainnet, or None when the chain is below stage 4 or its sets name none
    (then nothing is filtered). A chain at stage 4 or 5 is grouped by what it runs, not by what it has proposed or tries on a testnet."""
    if c['stage'] < 4:
        return None
    fams = {s['family'] for s in c.get('sig_sets') or [] if s.get('role') in LIVE_ROLES}
    return fams or None


def nist_map(c):
    """[{fam, scheme, st, var}] for the algorithm map: one entry per scheme the chain uses or proposes (a chain at stage 4 or 5: the
    families it has in use on mainnet only, see live_families)."""
    out = _nist_map(c)
    live = live_families(c)
    return out if live is None else [n for n in out if n['fam'] == 'other' or n['fam'] in live]


def _nist_map(c):
    text = (c['algo'].get('en') or '').lower()
    out = []
    for k, st in schemes(c):
        if k == 'none':
            continue
        if k == 'rainbow':  # a round 3 finalist of the original process, not selected in 2022; its round-2 SL1 parameters were practically
            # broken, and no source says every parameter set fails
            out.append({'fam': 'multivariate', 'scheme': 'Rainbow', 'st': 'dropped', 'var': False})
            continue
        if k == 'uov':  # a round 3 candidate of the additional signatures; the chain uses non-standard parameters
            out.append({'fam': 'multivariate', 'scheme': 'UOV', 'st': 'round3', 'var': dict(schemes(c)).get('uov') != 'round3'})
            continue
        if k == 'sqisign':  # a round 3 candidate, used with its round 3 parameters
            out.append({'fam': 'isogeny', 'scheme': 'SQIsign', 'st': 'round3', 'var': False})
            continue
        if k == 'other':
            fam = next((f for f, words in OWN_FAMILY if any(w in text for w in words)), None)
            out.append({'fam': fam or 'other', 'scheme': None, 'st': 'notnist', 'var': False})
            continue
        fam = 'lattice' if k in ('mldsa', 'falcon') else 'hash'
        scheme = {'mldsa': 'ML-DSA', 'falcon': 'Falcon', 'slhdsa': 'SLH-DSA', 'xmss': 'XMSS', 'wots': 'WOTS+'}[k]
        nst = {'mldsa': 'fips', 'falcon': 'draft', 'slhdsa': 'fips', 'xmss': 'sp800208', 'wots': 'notnist'}[k]
        out.append({'fam': fam, 'scheme': scheme, 'st': nst, 'var': st == 'var' and k != 'wots'})
        lab = scheme_labels(c).get(k)
        if lab:
            out[-1]['label'] = lab
    return out


def scheme_labels(c):
    """{scheme: {en, zh}}: the name a scheme goes by on every chip, status line and chart for this chain, where the plain
    'ML-DSA · NIST standard' form would say something wrong. A SPHINCS+ (pre-standard) label takes the SPHINCS+ chip's text;
    a chain can name its own in chains.json (scheme_label), e.g. a deterministic Falcon variant."""
    out = {}
    if 'sphincs' in c['algo_chips'] and 'fips205' not in c['algo_chips']:
        out['slhdsa'] = {'en': CHIPS['sphincs']['en'], 'zh': CHIPS['sphincs']['zh']}
    for k, st in _schemes(c):  # every set of a scheme is a version from before the standard: the signature table says "pre-standard", so does the line above it
        sets = [s for s in c.get('sig_sets') or [] if next((key for w, key in SET_KEY if w in s['scheme'].lower()), None) == k]
        if st == 'var' and sets and all(s.get('param_tag') == 'pre' for s in sets):
            out[k] = {'en': sets[0]['scheme'] + ' · pre-standard version', 'zh': sets[0]['scheme'] + ' · 标准前版本'}
    ml = [s for s in c.get('sig_sets') or [] if s['scheme'].startswith('ML-DSA')]
    if ml and all(s.get('conformance') for s in ml):  # 0.7.40: the sizes of ML-DSA, never shown to be FIPS 204
        out['mldsa'] = {'en': 'Sizes and API match ML-DSA-65, not shown to be FIPS 204', 'zh': '长度和接口与 ML-DSA-65 相符，没有证据表明就是 FIPS 204'}
    out.update(c.get('scheme_label') or {})
    return out


# The home page's "Signature family" row, in NIST's own families (IR 8528 tables, FIPS 204/205, SP 800-208). One chain can sit in
# several (it names two schemes); 'own' is a scheme the project designed and has not published for review; 'none' has no scheme yet.
SIG_FAMILIES = SIG.FAMILIES + ('own', 'none')
SIG_FAM_WORDS = {'lattice': 'lattice lattice-based 格 格密码 基于格的签名', 'hash': 'hash-based 哈希 哈希签名 基于哈希的签名',
                 'multivariate': 'multivariate 多变量 多变量签名', 'code': 'code-based 编码 编码密码', 'isogeny': 'isogeny-based 同源 同源密码',
                 'mpcith': 'mpc-in-the-head', 'symmetric': 'symmetric-based', 'notsig': 'proof stark 证明 用证明代替签名', 'own': '自研 自研方案 own design', 'none': ''}


def sig_families(c):
    """The families a chain's own page names: at stage 4 or 5 the ones in use on mainnet, before that the ones it proposes (nist_map).
    The counts across chains (the family table, the filter) read SIG.families_of instead."""
    f = {n['fam'] for n in nist_map(c) if n['fam'] != 'other'}
    sts = {st for _, st in schemes(c)}
    if 'custom' in sts or (nist_map(c) and not f):
        f.add('own')
    if 'none' in sts:
        f.add('none')
    return [k for k in SIG_FAMILIES if k in f]


# The "Standard status" row: NIST's track for each scheme a chain names, so a chain with two schemes counts under both. A variant of
# a NIST standard, or a scheme used with non-standard parameters, is only a variant (no outside review of what is used). Whether a parameter set has a published break is a separate fact (the 'broken' flag), never a status here.
SS_FILTER = STATUSES


SCHEME_FAM = {'mldsa': 'lattice', 'falcon': 'lattice', 'slhdsa': 'hash', 'xmss': 'hash', 'wots': 'hash', 'rainbow': 'multivariate', 'uov': 'multivariate', 'sqisign': 'isogeny'}


def row_status(c, s):
    """The standard status of one row of the signature table, in the filter's words. Falcon before FIPS 206 counts with FIPS 206, as its tag
    always has, unless the chain runs a variant of it; Dilithium and SPHINCS+ before the standards, and a round 3 candidate or an XMSS with
    parameters of its own, are "non-standard parameters"."""
    t, name = s['track'], (s['scheme'] + ' ' + (s.get('params') or '')).lower()
    if t in ('pre2', 'pre3'):
        return 'sel' if ('falcon' in name or 'fn-dsa' in name) and 'falcon' not in (c.get('scheme_label') or {}) else 'var'
    return 'var' if t in ('round3', 'hash') and not s.get('param_std') else t


def ss_filter(c):
    """Every standard status of the chain, read from its signature table (0.7.63). It came from the tags, which are kept by hand: Bitcoin and
    Ethereum Classic, each with a numbered proposal that names its scheme, stood under "No post-quantum signature scheme", and QRL's XMSS,
    older than SP 800-208, under that standard. A chain at stage 4 or 5 counts by what it runs on mainnet, as sig_families does."""
    live, rows = live_families(c), [s for s in c.get('sig_sets') or [] if s.get('track') and s['role'] != 'legacy']
    if rows:
        sts = {row_status(c, s) for s in rows if live is None or s['role'] in LIVE_ROLES}
    else:
        sts = {st for k, st in schemes(c) if live is None or SCHEME_FAM.get(k) in live or k not in SCHEME_FAM}
    return [k for k in SS_FILTER if k in sts]


def standard_status(c):
    """The chain's best standard status, used where one value is needed (the security level, the sort order)."""
    return ss_filter(c)[0]


# Parameter sets named in the algorithm text, with their NIST security category (FIPS 204 and 205, the Falcon
# specification) and the reference size id in data/signature-sizes.json.
PARAMS = ((r'ML-DSA-44', 'ML-DSA-44', 2, 'mldsa44'), (r'ML-DSA-65|Dilithium3', 'ML-DSA-65', 3, 'mldsa65'),
          (r'ML-DSA-87|Dilithium-5', 'ML-DSA-87', 5, 'mldsa87'), (r'Falcon-512', 'Falcon-512', 1, 'falcon512'),
          (r'Falcon-1024', 'Falcon-1024', 5, 'falcon1024'), (r'SLH-DSA-SHA2-128s', 'SLH-DSA-SHA2-128s', 1, 'slh128s'),
          (r'SLH-DSA-SHAKE-128s', 'SLH-DSA-SHAKE-128s', 1, 'slh128s'), (r'SLH-DSA-SHAKE-256f', 'SLH-DSA-SHAKE-256f', 5, 'slh256f'),
          (r'SLH-DSA-SHAKE-256s', 'SLH-DSA-SHAKE-256s', 5, 'slh256s'))


# how the reference sizes name a set (the size records tell encodings of one set apart; the line already gives the bytes)
SET_NAME = {'falcon512c': 'Falcon-512', 'falcon512n': 'Falcon-512'}


def algo_params(c, sizes):
    """NIST security category and reference sizes of the parameter sets the chain's algorithm text names.
    A project's own construction or variant is 'unassessed': we do not rate a scheme no outside body has reviewed."""
    st = standard_status(c)
    if st in ('custom', 'var', 'dropped', 'round3'):
        return {'level': 'unassessed', 'params': []}
    if st == 'none':
        return {'level': None, 'params': []}
    # 0.7.32: a chain with a signature table is read from that table, not from the wording above it. Four pages said "parameter set not
    # stated" over a table that stated it (Ethereum, TRON, Sui, Bittensor), and TRON's key size differed by a byte between the two.
    if c.get('sig_sets') is not None:
        by, params, levels, rows = {p['id']: p for p in sizes.values()}, [], set(), SIG.current_sets(c)
        # the category covers what an account can sign with now: on the mainnet, or, where nothing runs there, on the test network
        counted = next((x for x in (('default', 'selectable'), SIG.TESTNET_ROLES) if any(r['role'] in x for r in rows)), ())
        given = {i for r in rows if re.search(r'\(\d+ B, [\d-]+ B', r.get('params') or '') for i in SIG.size_ids_of(r)}  # the table gives these bytes: not said twice
        for r in rows:
            for i in SIG.size_ids_of(r):
                p = by[i]
                if r['role'] in counted and p['nist_category']:
                    levels.add(p['nist_category'])
                name = SET_NAME.get(i, p['name'])
                if i in given or not re.match(r'(?:ML-DSA|Falcon|FN-DSA|SLH-DSA)-[\w-]+$', name):
                    continue
                if 'SHAKE' in r['params'] and 'SHA2' not in r['params']:
                    name = name.replace('SHA2', 'SHAKE')
                row = {'name': name, 'level': p['nist_category'], 'pk': p['public_key_bytes'], 'sig': p['signature_bytes']}
                if row not in params:
                    params.append(row)
        return {'level': sorted(levels) or 'no_category', 'params': params, 'open': []}
    text = c['algo']['en'].replace('Falcon-512/1024', 'Falcon-512, Falcon-1024')
    # validator-only signatures (e.g. block seals) are not holders' signatures and carry no level here
    text = '; '.join(part for part in text.split('; ') if 'validator' not in part.lower())
    # "ML-DSA-44/65/87" names three parameter sets
    text = re.sub(r'ML-DSA-(\d+)((?:/\d+)+)', lambda m: ', '.join('ML-DSA-' + n for n in [m.group(1)] + m.group(2).strip('/').split('/')), text)
    found = []
    for pat, label, cat, sid in PARAMS:
        m = re.search(pat, text)
        if m:
            s = sizes.get(sid) or {}
            found.append((m.start(), {'name': label, 'level': cat, 'pk': s.get('public_key_bytes'), 'sig': s.get('signature_bytes')}))
    # XMSS: no reference size unless the entry names the parameter set the mainnet uses (tree height and hash).
    params = [p for _, p in sorted(found, key=lambda x: x[0])]
    levels = sorted({p['level'] for p in params if p['level']})
    # A family the chain names without a parameter set (e.g. "ML-DSA" beside "Falcon-512") is listed as open,
    # so a level found for one family is never read as covering the other.
    chips, named = set(c['algo_chips']), {p['name'].split('-')[0] for p in params}
    fams = [('ML-DSA', 'fips204' in chips), ('Falcon', 'falcon' in chips), ('SLH-DSA', bool(chips & {'fips205', 'sphincs'}))]
    open_ = [f for f, used in fams if used and f.split('-')[0] not in named]
    # a script that accepts every FIPS 205 parameter set covers categories 1, 3 and 5
    if not levels and re.search(r'all 12 parameter sets', text) and 'fips205' in c['algo_chips']:
        return {'level': [1, 3, 5], 'params': [], 'open': []}
    if not levels:
        return {'level': 'not_stated', 'params': params, 'open': []}
    return {'level': levels, 'params': params, 'open': open_}


COVERAGE = {5: 'default', 4: 'optin', 3: 'testnet'}
DAY = re.compile(r'^\d{4}-\d{2}-\d{2}$')
MONTH = re.compile(r'^\d{4}-\d{2}(-\d{2})?$')
DATED = re.compile(r'^\d{4}-(\d{2}(-\d{2})?|Q[1-4])$')  # a day, a month or a quarter (2025-Q1)


def day_of(d):
    """A sortable day for a milestone date: a month counts as its 15th, a quarter as the 15th of its middle month
    (the same convention as sortKey in app.js)."""
    if re.fullmatch(r'\d{4}-Q[1-4]', d):
        return f'{d[:4]}-{(int(d[-1]) - 1) * 3 + 2:02d}-15'
    return d if DAY.match(d) else d + '-15'


def progress(c, checked):
    """Post-quantum progress recorded on this site: dated milestones that are post-quantum events under docs/stages.md
    (not our own checks, and not entries marked progress: false, such as ordinary releases, comments or target dates).
    n90 counts those with a primary source in the 90 days to the check date; latest is the newest of any grade."""
    today = date.fromisoformat(checked)
    year_ago = f"{today.year - 1}{checked[4:10]}"  # compared as text: 29 February needs no day in the year before
    ev = [m for m in c.get('milestones', []) if m.get('verified', True) and m.get('pq') != 'none' and not m.get('checked') and m.get('progress', True) and DATED.match(m.get('date') or '')]
    age = lambda m: (today - date.fromisoformat(day_of(m['date']))).days
    n90 = sum(1 for m in ev if m.get('grade', 'primary') == 'primary' and 0 <= age(m) <= 90)
    y1 = any(age(m) >= 0 and day_of(m['date']) >= year_ago for m in ev)  # 12 calendar months, as the home filter says
    last = max(ev, key=lambda m: day_of(m['date']), default=None)
    latest = {'date': last['date'], 'en': last['name'], 'zh': last.get('zh'), 'grade': last.get('grade', 'primary'),
              'url': last.get('source_url'), 'type': last['type']} if last else None
    # the "Latest milestone" column: the newest dated timeline row, our own checks excepted; a row that is not counted as
    # progress (progress: false) still shows there, marked as not counted
    rows = [m for m in c.get('milestones', []) if m.get('verified', True) and m.get('pq') != 'none' and not m.get('checked') and ANS.own_step(m) and DATED.match(m.get('date') or '')]
    # 0.7.39: a post-quantum native chain's newest row is one about its post-quantum work, not upkeep, so that the table, the comparison and
    # the home card of native chains (native_activity) name the same one (Raqcoin and QRL had two "latest" on one page)
    if category_of(c) == 'native':
        rows = [m for m in rows if m.get('news') and about_pq(m['news'])] or rows
    row = max(rows, key=lambda m: day_of(m['date']), default=None)
    last = {'date': row['date'], 'en': row['name'], 'zh': row.get('zh'), 'grade': row.get('grade', 'primary'),
            'url': row.get('source_url'), 'type': row['type'], 'news': row.get('news'), 'np': row.get('progress') is False} if row else None
    return {'n90': n90, 'y1': y1, 'latest': latest, 'last': last}


GITHUB_LABEL = re.compile(r'^GitHub · (\S+/\S+) · (.+)$')


def source_label_zh(label):
    """A source label the data gives the same in both languages ("GitHub · owner/repo · README.md") reads in Chinese the way the
    page names a repository elsewhere (「GitHub 代码库 owner/repo」); the file or proposal name after it stays as written."""
    if isinstance(label, dict) and label.get('en') == label.get('zh'):
        m = GITHUB_LABEL.match(label['en'])
        if m:
            return {'en': label['en'], 'zh': f'GitHub 代码库 {m.group(1)} · {m.group(2)}'}
    return label


def field(c, key):
    """A researched field (migration, audit, exposure) as the page shows it, or None when not recorded."""
    x = c.get(key)
    if not x:
        return None
    x = dict(x, source_label=source_label_zh(x['source_label'])) if x.get('source_label') else x
    return {k: x.get(k) for k in ('value', 'en', 'zh', 'source_url', 'source_label', 'grade', 'date', 'auditor', 'figure', 'figure_zh', 'publisher', 'publisher_zh', 'explain') if x.get(k) is not None}


# The site mark: a staircase of six steps, one per stage, on a dark tile. Inline in the header; also the favicon.
LOGO_BARS = ''.join(f'<rect x="{6 + i * 3.4:.1f}" y="{25 - (i + 1) * 3}" width="3.5" height="{(i + 1) * 3}" fill="{col}"/>'
                    for i, col in enumerate(('#5a4d9c', '#6f5dc2', '#8873e0', '#a596f4', '#c5bcfd', '#ece8ff')))
LOGO_SVG = f'<svg class="logo" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect width="32" height="32" rx="8" fill="#1c1630"/>{LOGO_BARS}</svg>'


# a native chain with old addresses whose coins the holder still moves; validate.py wants this or "no classical-key coins to move" in every native record
MOVE_PART = r'ha(?:ve|s) to be moved|must be moved|until they are moved'
STAGE_NAMES = {'en': ['No public work', 'Research', 'Proposal', 'Testnet', 'Mainnet opt-in', 'Mainnet default'],
               'zh': ['暂无公开进展', '研究', '提案', '测试网', '主网可选', '主网默认']}


def stage_list(lang):
    return ('，' if lang == 'zh' else ', ').join(f'{i} {n.lower()}' for i, n in enumerate(STAGE_NAMES[lang]))


KIND_ZH = {
    'algorithm specification or reference implementation': '算法规范或参考实现', 'attack reproduction': '攻击复现',
    'community research': '社区研究', 'community-maintained project information': '社区维护的项目信息',
    'ecosystem block explorer': '生态区块浏览器', 'pinned source code': '固定版本的源代码',
    'pinned source documentation': '固定版本的源码文档', 'pinned source repository': '固定版本的代码库',
    'project block explorer': '项目区块浏览器', 'project documentation': '项目文档',
    'project foundation website': '项目基金会官网', 'project node API': '项目节点接口', 'project release record': '项目发布记录', 'project website': '项目官网',
    'standards body': '标准机构', 'standards body forum update': '标准机构论坛公告',
    'third-party submission hosted by SEC': 'SEC 网站上的第三方材料',
}

TEXT = {
    'en': {'brand': 'Post-Quantum Blockchains', 'title_tail': '', 'other_lang': '中文', 'other_lang_label': '切换到中文', 'skip': 'Skip to content', 'gh': 'Data on GitHub', 'star': 'Star', 'star_t': 'Follow updates: star the project on GitHub', 'check': 'Find a coin…', 'menu': 'Menu', 'theme': 'Switch to light mode', 'og_locale': 'en_US',
           'home_title': 'Post-Quantum Blockchains: {total} chains rated 0 to 5, with sources',
           'home_desc': '{live} of {total} blockchains offer post-quantum signatures on mainnet: {default} by default, {optin} as an opt-in. Look up your coin to see whether you can use them today.',
           'og_alt': 'Post-Quantum Blockchains: {n} chains rated from stage 0 to 5, each checked against primary sources.',
           'method_title': 'Method: how a blockchain\'s quantum-resistance stage (0–5) is decided',
           'data_title': 'Data, API and embeds',
           'arch_title': 'Data version {v}: the charts as published',
           'vf_title': 'Check a chart or screenshot ID',
           'data_desc': 'Download the data, read it as a JSON API, embed a live badge or card for any chain, and see the license. CC BY 4.0: free to republish with credit.',
           'changes_title': 'Updates: latest post-quantum blockchain milestones',
           'feed_title': 'Changes in post-quantum blockchains',
           'changes_desc': 'What the daily automated check found: new releases, proposal status changes, network status changes and stage changes, each with its source.',
           'att_title': 'Quantum attention: posts on X about quantum and crypto, week by week',
           'att_desc': 'Posts on X mentioning quantum and crypto keywords, daily counts since 2018 from X’s official counts, with the peaks and what happened at the same time. CC BY 4.0: free to republish with credit.',
           'x_title': 'What blockchains say about their quantum plans on X',
           'fail_t': 'Part of this page did not load.', 'fail_a': 'Reload', 'fail_old': 'Search and filters need a newer browser.', 'nf_title': 'Page not found', 'nf_h': 'This page does not exist.', 'nf_p': 'The link may be old, or the chain may be listed under another name. Search the table or start from the overview.',
           'nf_search': 'Search chains, schemes or tickers', 'nf_go': 'Search', 'nf_all': 'All chains',
           'nf_none': 'No chain found for “{q}”.', 'nf_dym': 'Did you mean: ', 'nf_native': 'See the post-quantum native chains', 'nf_hint': 'Try the English name or the ticker (such as BTC or ETH).',
           'nf_token': '{n}{s} is a token, not a chain ({r}), so it has no page here. What it can do about quantum attacks depends on the chain it is held on.',
           'nf_addr': 'This looks like an address, not a coin.', 'ac_go': 'Quantum address check',
           'nf_no': 'We have no page for “{q}”.', 'nf_why': 'If it is a chain, we have not listed it.', 'nf_rules': 'Listing rules', 'nf_closed': '{n}{s} has no page yet. {note}',
           'nf_tok': ['A token follows the chain it is held on: ', 'TRON', ' (TRC-20), ', 'Ethereum', ' (ERC-20), ', 'BNB Chain', ' (BEP-20) or ', 'Solana', ' (SPL).'],
           'about_title': 'About this tracker: who builds it and how stages are set',
           'about_desc': 'Who builds and reviews the tracker, how chains are rated, how it is funded, what the author discloses and how to reach us.',
           'disc_title': 'Disclaimer: what this tracker can and cannot tell you',
           'disc_desc': 'What the tracker is and is not: a record of what is live, checked against primary sources. Not investment advice, not a security rating and not a forecast.',
           'ms_title_t': 'When post-quantum signatures reached mainnet: milestone timeline',
           'dz_title_t': 'Post-quantum signatures: which are standards, which chains use them',
           'dzp_title_t': lambda n: f'{n}: NIST post-quantum signatures and the chains using them',
           'of_title_t': 'Government deadlines'},
    'zh': {'brand': '抗量子区块链进度表', 'title_tail': '', 'other_lang': 'English', 'other_s': 'EN', 'other_lang_label': 'EN: Switch to English', 'skip': '跳到正文', 'gh': '数据在 GitHub', 'star': '点星', 'star_t': '在 GitHub 点星，关注更新', 'check': '查一个币…', 'menu': '菜单', 'theme': '切换到浅色模式', 'og_locale': 'zh_CN',
           'home_title': '抗量子区块链进度表：{total} 条链走到哪一步，逐条附出处',
           'home_desc': '{total} 条区块链中，{live} 条的主网支持抗量子签名：{default} 条默认使用，{optin} 条可选。查你的币现在能不能用。',
           'og_alt': '抗量子区块链进度表：{n} 条链按阶段 0 到 5 评定，每条都对照出处核对。',
           'method_title': '方法说明：区块链抗量子阶段（0–5）怎么判定',
           'data_title': '数据、接口和嵌入',
           'arch_title': '数据版本 {v}：发布时的原版图表',
           'vf_title': '核对图或截图的编号',
           'data_desc': '下载数据、按 JSON 接口读取、给任意一条链嵌入实时更新的徽章或卡片，以及授权说明。CC BY 4.0：注明出处即可转载。',
           'changes_title': '动态：最新抗量子进展',
           'feed_title': '变化记录',
           'changes_desc': '每日巡查发现的变化：新发布版本、提案状态、网络状态和阶段调整，每条都附出处。',
           'att_title': '量子关注度：X 上谈量子和加密的帖子，按周',
           'att_desc': 'X 上提到量子和加密关键词的帖子，2018 年起逐日统计，来自 X 官方计数，标出高峰和同期发生的事。',
           'x_title': '各条链在 X 上怎么谈抗量子',
           'fail_t': '页面没有完全加载。', 'fail_a': '重新加载', 'fail_old': '搜索和筛选需要更新的浏览器。', 'nf_title': '页面不存在', 'nf_h': '这个页面不存在。', 'nf_p': '链接可能已经过时，或者这条链用的是另一个名字。可以在表格里搜索，或者从总览开始。',
           'nf_search': '搜索链、签名方案或代码', 'nf_go': '搜索', 'nf_all': '全部链',
           'nf_none': '没找到这条链：「{q}」。', 'nf_dym': '你要找的是不是：', 'nf_native': '看原生抗量子链', 'nf_hint': '试试英文名、代号（如 BTC、ETH），或中文名的拼音（如狗狗币打 gougoubi 或 ggb）。',
           'nf_token': '{n}{s}是代币，不是链（{r}），所以本站没有它的页面。它能不能应对量子攻击，取决于它放在哪条链上。',
           'nf_addr': '这看起来是一个地址，不是币。', 'ac_go': '地址公钥自查',
           'nf_no': '本站没有「{q}」的页面。', 'nf_why': '如果它是一条链，本站还没有收录它。', 'nf_rules': '收录规则', 'nf_closed': '{n}{s}暂时没有页面。{note}',
           'nf_tok': ['代币跟着所在的链走，看', '波场', '（TRC-20）、', '以太坊', '（ERC-20）、', 'BNB Chain', '（BEP-20）或 ', 'Solana', '（SPL）。'],
           'about_title': '关于本站：谁在做、阶段怎么定',
           'about_desc': '谁在做、谁在复核这份进度表，阶段判定方法，资金从哪来，作者的利益披露，以及怎么联系我们。',
           'disc_title': '免责声明：这份进度表能说明什么、不能说明什么',
           'disc_desc': '这份进度表是什么、不是什么：只记录已经上线的内容，并对照出处核对；不是投资建议，不是对链的整体评级，也不做预测。',
           'ms_title_t': '抗量子签名哪天上了主网：里程碑时间线',
           'dz_title_t': '抗量子签名算法：哪些已定为标准、哪些链在用',
           'dzp_title_t': lambda n: f'{n.replace("(", "（").replace(")", "）")}：署名的 NIST 抗量子签名方案和在用的链',
           'of_title_t': '政府期限'},
}


class ZhText(HTMLParser):
    """Collects the text a reader sees (text nodes, tooltips, labels), skipping scripts, styles and code samples. A span.nb-w (a
    hyphenated name kept on one line, app.js zhKeep) does not split the text around it: a quote reads as one."""
    def __init__(self):
        super().__init__()
        self.out, self.skip, self.hy, self.buf = [], 0, 0, []

    def flush(self):
        if self.buf and ''.join(self.buf).strip():
            self.out.append(''.join(self.buf))
        self.buf = []

    def handle_starttag(self, tag, attrs):
        if tag == 'span' and (('class', 'nb-w') in attrs or ('class', 'nb-l') in attrs):
            self.hy += 1
            return
        self.flush()
        if tag in ('script', 'style', 'pre'):
            self.skip += 1
        self.out += [v for k, v in attrs if k in ('data-def', 'data-title', 'data-tip', 'aria-label', 'placeholder', 'title', 'content') and v]

    def handle_endtag(self, tag):
        if tag == 'span' and self.hy:
            self.hy -= 1
            return
        self.flush()
        if tag in ('script', 'style', 'pre'):
            self.skip -= 1

    def handle_data(self, data):
        if not self.skip:
            self.buf.append(data)

    def close(self):
        super().close()
        self.flush()


CJK = re.compile(r'[\u4e00-\u9fff]')
# Technical notation stays ASCII in Chinese text: a field, GF(256), and a scheme with its parameters, Rainbow(16,32,32,32). Only this shape.
NOTATION = re.compile(r'\bGF\(\d+\)|\b[A-Z][A-Za-z0-9+]*\(\d+(?:,\d+)*\)')


def zh_punctuation_errors(page_html):
    """Chinese text must use full-width punctuation. A comma or colon between digits (3,428 / 11:32) is fine."""
    p = ZhText()
    p.feed(page_html)
    p.close()
    errors = []
    for s in p.out:
        if not CJK.search(s):
            continue
        # English titles quoted in 「」 keep their own punctuation.
        s = re.sub(r'「[^」]*」', lambda m: m.group(0) if CJK.search(m.group(0)[1:-1]) else '「」', s)
        s = NOTATION.sub('', s)
        for i, ch in enumerate(s):
            if ch in ',;:()?!' and not (ch in ',:' and s[i - 1:i].isdigit() and s[i + 1:i + 2].isdigit()):
                errors.append(f'{ch!r} in: {s.strip()[:160]}')
                break
    return errors


# Words a tracker must not use as a conclusion: it rates what is live, it doesn't call anything safe,
# forecast prices or tell anyone to buy or sell. Quoted titles and claims ("...", 「...」) are exempt, and so are
# names of things that are not verdicts: 安全审计 (security audit), 安全认证 (certification), 安全官 (a job title).
# "official proposal repository" is banned too: Bitcoin and other chains with no official team have a proposal repository,
# not an official one (BIPs are community documents whose numbers and status the BIP editors handle).
BANNED_EN = re.compile(r'\b(safe|safely|safety|guarantee[sd]?|quantum[- ]proof|unhackable|unbreakable|buy|sell|price target|official proposal repo\w*)\b', re.I)
# 安全 as a verdict is banned; as part of a name it is not (安全审计 audit, 安全认证 certification, 安全官 officer, 安全评级 a security rating ("not a security rating"), and
# the agencies and systems named on the official timeline page, among them Canada's 网络安全中心, its Centre for Cyber Security)
BANNED_ZH = re.compile(r'安全(?!审计|认证|官|类别|评级)|防量子|买入|卖出|目标价|抄底|稳赚|官方提案库')
# the one place the word may stand unquoted: the question a searcher types ("Is Bitcoin quantum safe?"), which an English
# chain page's FAQ asks in the searcher's words and answers with facts (safe_answer); never an answer or a verdict
QUOTED = re.compile(r'quantum safe\?|"[^"]*"|“[^”]*”|「[^」]*」|‘[^’]*’|美国国家安全局|国家安全系统|国家安全备忘录|英国国家网络安全中心|网络安全中心|美国网络安全与基础设施安全局')


# a page's content-security-policy lists its scripts by hash, and base64 can spell a banned word ("sha256-…/buY=" stopped the
# deploy of 2026-12-17): a hash is not text
CSP_HASH = re.compile(r"'sha(?:256|384|512)-[A-Za-z0-9+/=_-]+'")


def banned_words(text):
    t = QUOTED.sub('', CSP_HASH.sub('', text))
    return [m.group(0) for m in BANNED_EN.finditer(t)] + [m.group(0) for m in BANNED_ZH.finditer(t)]


class Links(HTMLParser):
    """Collects the links (href, src) and element ids of a page."""
    def __init__(self):
        super().__init__()
        self.links, self.ids = [], set()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get('id'):
            self.ids.add(a['id'])
        for k in ('href', 'src'):
            if a.get(k):
                self.links.append(a[k])


def broken_internal_links(out, base, pending=frozenset()):
    """Every link inside the site (pages, assets, anchors, language switch) must reach a file and, with #, an id.
    `pending`: images scripts/og_cards.py draws after the build (link-preview cards, the news moment's ready images); it
    checks that each one is then there."""
    pages = {}
    for f in out.rglob('*.html'):
        p = Links()
        p.feed(f.read_text(encoding='utf-8'))
        pages[f] = p
    errors = []
    for f, p in pages.items():
        for link in p.links:
            target = link.replace(ORIGIN, '', 1) if link.startswith(ORIGIN + base) else link
            if target.startswith(('http://', 'https://', 'mailto:', 'data:')):
                continue
            path, _, frag = target.partition('#')
            path = path.split('?')[0]
            frag = frag.split('?')[0]  # "#chains?sort=stage_d": the table at #chains, opened with those filters
            if not path:
                dest = f
            elif path.startswith(base):
                dest = out / path[len(base):]
                if path.endswith('/') or dest.is_dir():
                    dest = dest / 'index.html'
            else:
                errors.append(f'{f.relative_to(out)}: link outside the site base: {link}')
                continue
            if not dest.exists() and str(dest.relative_to(out)) not in pending:
                errors.append(f'{f.relative_to(out)}: broken link {link}')
            elif frag and frag != 'v' and dest.suffix == '.html' and frag not in pages[dest].ids:  # "#v?sizes=all": a choice on the page, not a place (VSTEP in app.js)
                errors.append(f'{f.relative_to(out)}: missing anchor {link}')
    return errors


def load(rel, default=None):
    p = ROOT / rel
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else default


def link_label(u):
    """A source link's words, in plain language, from the address itself (12-03: no raw long addresses as link text): a pull
    request is "PR #33163" (the repository in its tooltip), an improvement proposal file is "BIP-360 text" (「BIP-360 正文」), a
    code file is its name with the lines, a release its tag. Other addresses keep their short form."""
    m = re.match(r'https?://(?:www\.)?([^/]+)(/[^?#]*)?(?:\?[^#]*)?(?:#(.*))?$', u)
    if not m:
        return None
    hst, path, frag = m.group(1).lower(), m.group(2) or '', m.group(3) or ''
    parts = [x for x in path.split('/') if x]
    both = lambda en, zh=None: {'en': en, 'zh': zh or en}
    prop = lambda f: re.match(r'(bip|eip|cip|sip|tip|zip|nep|aip|chip|xls|sep|pip|kip|mip)-?0*(\d+)\b', f, re.I)
    if hst == 'github.com' and len(parts) >= 2:
        # the kind and number; the repository goes in the link's tooltip (a repository name repeated across a page's
        # sources read as noise, 12-03). A folder keeps its path, which is what it is.
        r, rest = f'{parts[0]}/{parts[1]}', parts[2:]
        gh = lambda en, zh=None, t=None: {'en': en, 'zh': zh or en, 'title': t or r}
        if len(rest) >= 2 and rest[0] == 'pull':
            return gh(f'PR #{rest[1]}')
        if len(rest) >= 2 and rest[0] == 'issues':
            return gh(f'Issue #{rest[1]}', f'议题 #{rest[1]}')
        if len(rest) >= 2 and rest[0] == 'commit':
            return gh(f'Commit {rest[1][:7]}', '提交记录', f'{r}@{rest[1][:7]}')
        if len(rest) >= 3 and rest[:2] == ['releases', 'tag']:
            return gh(f'Release {rest[2]}', f'发布版 {rest[2]}')
        if len(rest) >= 3 and rest[0] == 'tree':
            return gh(rest[-1])
        if len(rest) >= 3 and rest[0] == 'blob':
            f = rest[-1]
            p = prop(f)
            if p:
                return both(f'{p.group(1).upper()}-{p.group(2)} text', f'{p.group(1).upper()}-{p.group(2)} 正文')
            ln = re.match(r'L(\d+)(?:-L(\d+))?$', frag)
            if ln:
                span = ln.group(1) + (f'–{ln.group(2)}' if ln.group(2) else '')
                return gh(f'{f}, line{"s" if ln.group(2) else ""} {span}', f'{f} 行 {span}')
            return gh(f)
    # a block explorer's transaction or block page: what it is and its short id; the explorer goes in the tooltip (12-03)
    if len(parts) == 2 and parts[0] in ('tx', 'transaction') and len(parts[1]) > 16:
        return {'en': f'Transaction {parts[1][:6]}…', 'zh': f'交易{parts[1][:6]}…', 'title': f'{hst} · {parts[1]}'}
    if len(parts) == 2 and parts[0] in ('block', 'blocks'):
        n = f'{int(parts[1]):,}' if parts[1].isdigit() else parts[1][:8] + '…'
        return {'en': f'Block {n}', 'zh': f'区块 {n}', 'title': hst}
    if hst == 'eips.ethereum.org' and parts and prop(parts[-1]):
        p = prop(parts[-1])
        return both(f'EIP-{p.group(2)}')
    # anything else gets no words here: the page names it with srcShort() in scripts/site/app.js, the one rule for a link
    # without its own words (12-10: raw addresses such as "delvingbitcoin.org/t/…" were link text on 95 chain pages)
    return None


def source_kind(u):
    """A source in one or two words, for a table's source column (0.7.56: every row said "source"): PR #12, SIP-5, code, or what kind of page it is."""
    lb, (hst, path) = link_label(u) or {}, re.match(r'https?://(?:www\.)?([^/]+)(/[^?#]*)?', u).groups()
    m = re.search(r'/merge_requests/(\d+)', path or '')
    p = re.search(r'\b(bip|eip|cip|sip|tip|zip|nep|aip|cap|xls|sep|kip|mip|bep|aep|iip)-?0*(\d+)\b', path or '', re.I)
    if m:
        return {'en': f'MR !{m.group(1)}', 'zh': f'MR !{m.group(1)}'}
    if re.match(r'(PR|Issue) #', lb.get('en', '')):
        return {'en': lb['en'], 'zh': lb['zh']}
    if p:
        return {'en': f'{p.group(1).upper()}-{p.group(2)}', 'zh': f'{p.group(1).upper()}-{p.group(2)}'}
    if re.search(r'\.(go|rs|py|h|c|cpp|cc|java|scala|js|ts|kt|sh|sol|cairo)$', path or ''):
        return {'en': 'Code', 'zh': '代码'}
    if hst in ('github.com', 'gitlab.com') or (path or '').endswith('.pdf'):
        return {'en': 'Document', 'zh': '文档'}
    # a link is never named by its raw address (scripts/validate.py link_text_errors)
    if hst == 'x.com':
        return {'en': 'X post', 'zh': 'X 帖子'}
    m = re.search(r'/proposals?/(\d+)', path or '')
    if m:
        return {'en': f'Proposal {m.group(1)}', 'zh': f'提案 {m.group(1)}'}
    if re.match(r'(forum|gov|governance|research)\.', hst) or hst == 'delvingbitcoin.org' or '/t/' in (path or ''):
        return {'en': 'Forum', 'zh': '论坛'}
    if hst.startswith('blog.') or re.match(r'/(blog|news)/', path or ''):
        return {'en': 'Blog', 'zh': '博客'}
    if hst.startswith('docs.') or re.match(r'/docs/', path or ''):
        return {'en': 'Docs', 'zh': '文档'}
    return {'en': 'Website', 'zh': '官网'}


# The three categories the whole site uses, from two facts and nothing else (not the stage, not the market cap):
# is there a mainnet, and did that mainnet start with post-quantum signatures by default (docs/stages.md, "Categories").
CATEGORIES = ('needs_upgrade', 'native', 'pre_mainnet')


def category_of(c):
    # 0.7.67: a network that calls itself mainnet and is built for post-quantum signatures, but on which none has been seen, is not "native by default" yet (QANplatform)
    if c['network_status'] != 'mainnet' or (c['kind'] == 'native' and c['stage'] < 5):
        return 'pre_mainnet'
    return 'native' if c['kind'] == 'native' else 'needs_upgrade'


def group_of(c, rank):
    """Legacy field kept in the API and CSV for existing users (use category): top, optin, native or early."""
    if category_of(c) == 'pre_mainnet':
        return 'early'
    if c['kind'] == 'native':
        return 'native'
    if rank is not None or c['stage'] < 4:
        return 'top'
    return 'optin'


# Which milestone types support each stage, for the source linked from a chain page's opening answer.
BASIS_TYPES = {5: ('mainnet',), 4: ('mainnet', 'wallet', 'thirdparty'), 3: ('testnet',), 2: ('proposal', 'code'),
               1: ('research', 'proposal', 'code'), 0: ('research', 'code', 'proposal')}
# Node endpoints answer only programs (POST queries, websockets), so a reader cannot open them as a citation.
NODE_ENDPOINT = re.compile(r'graphql|entrypoint|rpc', re.I)
SOURCE_ORDER = ('pinned source code', 'pinned source repository', 'project release record', 'project block explorer',
                'ecosystem block explorer', 'pinned source documentation', 'algorithm specification or reference implementation')


def words(text):
    """Words of four letters or more, and anything with a digit (BIP-360, #1104), for matching a source to the basis."""
    return {w for w in re.findall(r"[#\w][\w'-]*", (text or '').lower()) if len(w) >= 4 or any(ch.isdigit() for ch in w)}


def basis_source(c, projects, sources):
    """The one source the opening answer cites. 12-03: a chain names it with basis_cite, a source whose "supports" line
    says what in it backs the sentence (every chain at stage 2 or more must; scripts/validate.py checks it, and the build
    stops without it). A chain without one (stages 0 and 1, which cite where we looked) keeps the old choice: a listed
    project's strongest pinned primary source (code before docs); else the primary (else official) milestone of a type
    that supports the stage whose name shares the most words with the stage basis, newest first on ties; else the
    closest graded milestone, else the first source. Node endpoints are skipped: the chain page shows those readings in
    its network panel."""
    if c.get('basis_cite'):
        return c['basis_cite']['url']
    if c['stage'] >= 2:
        sys.exit(f"data/chains.json: {c['id']} is at stage {c['stage']} but names no basis_cite (the source whose supports line backs its stage sentence)")
    p = projects.get(c.get('projects_id')) if c.get('projects_id') else None
    ranked = [sources[sid] for sid in (p or {}).get('sources', []) if sources[sid]['source_type'] in SOURCE_ORDER]
    if ranked:
        return min(ranked, key=lambda s: SOURCE_ORDER.index(s['source_type']))['url']
    basis = words(c['stage_basis']['en'])
    ms = [m for m in c.get('milestones', []) if m.get('verified', True) and m.get('pq') != 'none' and m.get('source_url')
          and m.get('grade', 'primary') in ('primary', 'official') and not NODE_ENDPOINT.search(m['source_url'])]
    best = lambda xs: max(xs, key=lambda m: (len(words(m['name']) & basis), m.get('grade', 'primary') == 'primary', m.get('date') or ''))
    hits = [m for m in ms if m['type'] in BASIS_TYPES.get(c['stage'], ())]
    if hits or ms:
        return best(hits or ms)['source_url']
    first = (c.get('sources') or [None])[0]
    return first if isinstance(first, str) or first is None else first['url']


def stage_history(c, hist):
    """The chain's rating history, oldest first: its first published stage, then every change with reason and source.
    The last entry must end at the current stage, or the build stops."""
    changes = sorted(hist['changes'].get(c['id'], []), key=lambda x: x['date'])
    first = hist['first'].get(c['id'], hist['first_default'])
    start = changes[0]['from'] if changes else c['stage']
    rows = [{'date': first['date'], 'from': None, 'to': start, 'version': first['version']}]
    for x in changes:
        if x['from'] != rows[-1]['to']:
            sys.exit(f"data/stage-history.json: {c['id']} change on {x['date']} starts at {x['from']}, but the stage before it is {rows[-1]['to']}")
        rows.append({'date': x['date'], 'from': x['from'], 'to': x['to'], 'en': x['en'], 'zh': x['zh'], 'url': x['source_url'], **({} if x['chain_step'] else {'own': 1})})
    if rows[-1]['to'] != c['stage']:
        sys.exit(f"data/stage-history.json: {c['id']} history ends at stage {rows[-1]['to']}, but data/chains.json says {c['stage']}")
    return rows


HOLDER_KEYS = ('today', 'signal', 'action')


def holder_lines(c, holders):
    """The three sentences of the 'For holders' block: where a holder stands today, the signal to watch, and whether
    anything needs doing now. Every chain must have all three in both languages, or the build stops."""
    h = holders.get(c['id'])
    missing = [f'{k}.{l}' for k in HOLDER_KEYS for l in ('en', 'zh') if not ((h or {}).get(k) or {}).get(l)]
    if missing:
        sys.exit(f"data/holders.json: {c['id']} is missing {', '.join(missing)}")
    out = {k: h[k] for k in HOLDER_KEYS}
    for k in ('signal_items', 'answer', 'signs', 'when', 'asks', 'calls', 'where', 'which', 'limit'):
        if h.get(k):
            out[k] = h[k]
    if c['stage'] == 4 and not (all((h.get('where') or {}).get(l) for l in ('en', 'zh')) and all(x['url'].startswith('https://') for x in h['where'].get('src') or [{'url': ''}])):
        sys.exit(f"data/holders.json: {c['id']} is at stage 4 and has no `where` (the wallet or command, or that none is confirmed, with its source)")
    if not (h.get('answer') or LST.is_watch(c)):
        sys.exit(f"data/holders.json: {c['id']} is missing answer (where a holder stands today)")
    # an action line written word for word for several chains says only that there is nothing to do: the page says so briefly
    # (not where post-quantum is already the default: "nothing to switch to yet" is wrong there)
    if c['stage'] < 5 and sum(1 for k, x in holders.items() if k != 'about' and x['action']['en'] == h['action']['en']) > 1:
        out['noact'] = True
    return out


def limits_text(v, lang):
    """A chain's `note` for a static page. English pages write "25 Dec 2026", as app.js does (ISO_DAY there), never 2026-12-25."""
    t = (v.get('note') or {}).get(lang) or ''
    return t if lang == 'zh' else re.sub(r'(?<![\w/.-])\d{4}-\d\d-\d\d(?![\w/]|-\w)', lambda m: S._day(m.group(), 'en'), t)


LIMITS_H = {'en': 'Good to know', 'zh': '要留意的'}  # the heading over a chain's `note`, as on its page (nt_h in site/app.js)


_XC_DOC = {}


def x_community_doc():
    """The counts of the chains in the table. Who is pending listing is read from the same chains.json as every other place (load), so that a chain gets
    its row, its counts and their whole run on one and the same day (0.7.64)."""
    wait = frozenset(c['id'] for c in load('data/chains.json')['chains'] if LST.is_watch(c))
    k = (str(XC.path()), wait)
    if k not in _XC_DOC:
        _XC_DOC[k] = XC.load(wait)
    return _XC_DOC[k]


def still_nothing(c):
    """The checks that found nothing and still hold: a search for code, a proposal or a plan stops being shown once a
    later step of that kind (or a step further on) is in the timeline. The dated record itself stays in chains.json."""
    after = {'research': ('research', 'proposal', 'code', 'testnet', 'mainnet'), 'proposal': ('proposal', 'testnet', 'mainnet'), 'code': ('code', 'testnet', 'mainnet')}
    core = [m for m in c.get('milestones') or [] if m.get('date') and m.get('pq') == 'core']
    return [x for x in c.get('checks') or [] if x.get('nothing_found')
            and not any(m['type'] in after.get(x.get('type'), after['research']) and m['date'] > (x.get('date') or '') for m in core)]


# the day inside a sentence about our own check: "As of 2026-12-24, no public post-quantum work found.", "(checked 2026-12-10)"
OWN_DAY = re.compile(r'(?<=^As of )\d{4}-\d\d-\d\d(?=,)|(?<=^截至 )\d{4}-\d\d-\d\d|(?<=\(checked )\d{4}-\d\d-\d\d(?=\))|(?<=（)\d{4}-\d\d-\d\d(?= 核对）)')


def own_checks(c):
    """What the pages say about our own checks of a chain, all with one day: the day its whole page was last read against its sources
    (last_reviewed, the "checked" day in the page's header). A day stored beside a sentence is the day somebody first wrote it: nine pages
    said "we checked on 2 December" under a header that said 24 December (0.7.41). validate.py check_day_errors compares the two."""
    day, ls, none = c['last_reviewed'], c['latest_step'], c.get('nothing_public')
    dated = lambda x: x and {k: OWN_DAY.sub(day, s) if isinstance(s, str) else s for k, s in x.items()}
    own = none is not None or not any(m.get('date') and ANS.own_step(m) for m in c.get('milestones') or [])  # the newest step is a check of ours, not an event
    return {'nothing': none and dict(none, checked=day), 'noview': dated((c.get('network') or {}).get('view_none')),
            'latest': {'date': day if own and ls.get('is_check_date') else ls.get('date'), **(dated if own else dict)({'en': ls.get('text'), 'zh': ls.get('zh')}),
                       'news': ls.get('news'), 'checked': bool(ls.get('is_check_date'))}}


def chain_view(c, net, ranks, projects, sources, sizes, checked, hist=None, holders=None):
    n = net.get('chains', {}).get(c['id'], {})
    if (n.get('code') or {}).get('repo') and n['code']['repo'] != (c.get('code') or {}).get('repo'):  # 12-24: the last check read a repository the record no longer names (Injective): its counts say nothing about the chain
        n = {k: v for k, v in n.items() if k != 'code'} | {'status': 'ok' if n.get('status') == 'quiet' else n.get('status', 'unknown')}
    b = n.get('block', {})
    cn, ours = c.get('network') or {}, own_checks(c)
    # the page links to a page a person can read (network.view_url), never to the API the patrol reads; None = name only
    block = {'ok': bool(b.get('ok')), 'url': b.get('source'), 'view': cn.get('view_url'), 'q': b.get('queried_at_utc'), 'noview': ours['noview']}
    if b.get('ok'):
        block.update(h=b['height'], t=b['time_utc'], age=b['age_minutes'], reads=b.get('reads'))
    x = n.get('check')
    xchk = {'ok': bool(x.get('ok')), 'url': x.get('source'), 'view': (cn.get('check') or {}).get('view_url'), 'h': x.get('height'), 't': x.get('time_utc'), 'age': x.get('age_minutes')} if x else None
    spec = c.get('code') or {}
    code = None
    if spec:
        code = {'repo': spec.get('repo'), 'host': spec.get('host'), 'host_name': spec.get('host_name'), 'mirrors': spec.get('mirrors') or [], 'note': spec.get('note'), 'c90': None, 'also': []}
        got = n.get('code') or {}
        if got and 'error' not in got:
            code.update(rel=got.get('release'), rel_date=got.get('release_date'), rel_pre=bool(got.get('prerelease')),
                        rel_tag=bool(got.get('tag_only')), c90=got.get('commits_90d'), last=got.get('last_commit'),
                        branch=got.get('branch'), bots=got.get('bot_commits_90d'), q=(got.get('queried_at_utc') or n.get('block', {}).get('queried_at_utc') or net.get('checked_at_utc')))
        code['also'] = [{'repo': a['repo'], 'c90': a.get('commits_90d')} for a in n.get('code_also', []) if 'error' not in a]
    rank = ranks.get(c.get('coingecko_id')) if ranks else c.get('mcap_rank')
    if rank is not None and rank > TOP_N:
        rank = None
    srcs = []
    # an extra source may carry its own words in both languages ("label": {en, zh}, e.g. an article's title), used wherever
    # that address is listed; an older plain-text label is a note for reviewers and is not shown
    named = {s['url']: s['label'] for s in c.get('extra_sources') or [] if isinstance(s.get('label'), dict)}
    for s in c.get('sources') or []:
        u = s if isinstance(s, str) else s['url']
        srcs.append({'url': u, 'label': named.get(u) or link_label(u)})
    if c.get('projects_id'):
        p = projects.get(c['projects_id'])
        for sid in (p or {}).get('sources', []):
            s = sources[sid]
            srcs.append({'url': s['url'], 'label': link_label(s['url']),
                         'kind': {'en': s['source_type'], 'zh': KIND_ZH[s['source_type']]}})
    for s in c.get('extra_sources') or []:
        srcs.append({'url': s['url'], 'label': named.get(s['url']) or link_label(s['url'])})
    for r in c.get('sig_sets') or []:  # the page that proves the day of a row of the signature table
        if r.get('since_source'):
            srcs.append({'url': r['since_source'], 'label': named.get(r['since_source']) or link_label(r['since_source'])})
    # a source listed twice (a row moved into the evidence that was already cited) is shown once, with the label it had first
    seen_u = set()
    srcs = [dict(s, arc=archived(s['url'])) for s in srcs if not (s['url'] in seen_u or seen_u.add(s['url']))]
    proves = PV.rows(c, (holders or {}).get(c['id']), STEPS.load()['chains'].get(c['id'], {}), ((load(EXTRA['econ'], None) or {}).get('chains') or {}).get(c['id']), [s['url'] for s in srcs])
    looked = [dict(x, arc=archived(x['url'])) for x in PV.searched(c, still_nothing(c))] if c['stage'] == 0 else []
    gone = {u for r in proves if r['g'] == 'none' for u in r['urls']} | {x['url'] for x in looked}
    srcs = [s for s in srcs if s['url'] not in gone]
    at = {s['url']: i for i, s in enumerate(srcs)}
    bsrc = basis_source(c, projects, sources)
    bgrade = next((m.get('grade', 'primary') for m in c.get('milestones', []) if m.get('source_url') == bsrc), 'primary')
    since = c.get('pq_mainnet_since')
    scode = (STEPS.load()['chains'].get(c['id'], {}).get('code') or {}).get('state')
    sgg = SB.groups(c, bool(((holders or {}).get(c['id']) or {}).get('classic')))
    return {
        'id': c['id'], 'name': c['name'], 'zh_name': c.get('zh_name'), 'ticker': c['ticker'], 'kind': c['kind'],
        'listing': listing_view(c),  # scripts/listing.py decides what this means; never read it directly
        'icon': (ICONS / f"{c['id']}.png").exists(),
        # zh_aliases (双语审稿 12-10): Chinese names no longer shown (瑞波币, 艾达币) still find the chain in every search box
        'aliases': (c.get('aliases') or []) + [a for a in c.get('zh_aliases') or [] if a not in (c.get('aliases') or [])], 'pinyin': c.get('pinyin') or [], 'formerly': c.get('formerly'),
        # 0.7.61: a chain at stage 0 lists the places we looked in, by name (scripts/proves.py searched); from stage 1 on they are in the data only.
        # 0.7.32: not a check that a later step on the same page has overtaken
        'looked': looked,
        'group': group_of(c, rank), 'category': category_of(c), 'rank': rank, 'stage': c['stage'], 'algo': c['algo'], 'chips': [k for k in c['algo_chips'] if k != 'broken'], 'oldk': 'broken' in c['algo_chips'], 'fam': families(c), 'sfam': SIG.families_of(c) or ['none'], 'sfro': SIG.family_roles(c), 'pfam': sig_families(c), 'srole': scheme_roles(c), 'ssf': ss_filter(c),
        'consensus': c.get('consensus'), 'holder': c['holder_can_use_today'], 'note': c.get('note'), 'four': c.get('four'),
        'latest': ours['latest'],
        'checked': (n.get('block', {}).get('queried_at_utc') or net.get('checked_at_utc') or '')[:10] or None,
        'reviewed': c['last_reviewed'], 'basis': c['stage_basis'],
        'x_talk': sorted(({**t, 'bare': AGAIN.bare(t, (c['name'], c.get('zh_name') or ''))} for t in c.get('x_talk') or []), key=lambda t: t['date'], reverse=True),  # `bare`: its sentence as it stands beside the author
        # no company or foundation and no named developer on X: the X block shows this note (and the 7-day community count, when there is one)
        'use': usage_of(c), 'parts': PARTS.rows_of(c['id']) or None,
        'xc': XC.of_chain(x_community_doc(), c['id']),  # 0.7.29: community talk on X, the same 7-day windows for every chain
        # 0.7.4 (12-09): a stage sentence may be cut into parts, each with the source that backs it (basis_parts)
        'basis_parts': [{'en': x['en'], 'zh': x['zh'], 'url': x['url'], 'label': x['label']} for x in c.get('basis_parts') or []],
        'basis_src': bsrc, 'basis_lbl': (c.get('basis_cite') or {}).get('label'), 'basis_grade': bgrade, 'basis_more': c.get('stage_basis_more'),
        'since': since,
        # 0.7.31: the way from stage to stage, as the steps on the chain page, the timeline and the comparison show it (scripts/steps.py)
        'tags': SIG.sig_tags(c, STEPS.load()['chains'].get(c['id'], {}).get('planned')),
        # 0.7.39: a native chain whose own record says the start could not be read (Quantaureum) is not said to sign so "since genesis"
        **({'mig_part': True} if (c.get('migration') or {}).get('value') == 'native' and re.search(MOVE_PART, c['migration'].get('en') or '') else {}),
        **({'gen_open': True} if category_of(c) == 'native' and re.search(r'from genesis could not be checked|before that was not checked', (c.get('migration') or {}).get('en') or '') else {}),
        'steps': STEPS.rows_of(c, STEPS.load()['chains'].get(c['id'], {}), category_of(c) == 'native', bsrc, checked), 'way': STEPS.way(c, STEPS.load()['chains'].get(c['id'], {})),
        'status': standard_status(c), 'schemes': schemes(c), 'slab': scheme_labels(c), 'snote': c.get('status_note'), 'alab': c.get('algo_label'), 'tnet': c.get('test_network'), 'pqc': 'library' if c.get('pq_code') == 'merged' and scode == 'merged_library_only' else c.get('pq_code'), **({'unv': True} if scode == 'running_mainnet_not_verified' and c['stage'] < 4 else {}), 'sig_sets': c.get('sig_sets'), **({'par_zh': pz} if (pz := {r['params']: z for r in c.get('sig_sets') or [] if (z := SIG.params_zh(r['params'])) != r['params']}) else {}), 'nist': nist_map(c), 'ap': algo_params(c, sizes),
        'cov': c.get('avail') or COVERAGE.get(c['stage'], 'none'), 'agility': c['agility'], 'agility_note': c.get('agility_note'), 'mig': field(c, 'migration'), 'audit': field({'audit': STEPS.audit_of(c, STEPS.load()['chains'].get(c['id'], {}))}, 'audit'), 'expo': field(c, 'exposure'),
        'prog': progress(c, checked), 'scope': 'top' if rank is not None else 'other',
        'design': 'native' if c['kind'] == 'native' else ('upgraded' if c['stage'] >= 3 else 'notyet'), 'netw': 'mainnet' if c['network_status'] == 'mainnet' else 'testnet',
        'claim': bgrade == 'official' or bool(since and since.get('grade') == 'official'),
        # q: when the patrol read this chain (its block lookup, else the run); the page hides the status once it is 36 h old
        # run: when the patrol run that wrote these statuses started; the 36-hour rule counts from it for every chain (12-10)
        'net': {'status': n.get('status', 'unknown'), 'q': (b.get('queried_at_utc') or net.get('checked_at_utc')), 'run': net.get('checked_at_utc'), 'threshold': n.get('threshold_min'), 'block': block, 'code': code,
                'reason': c['network'].get('no_probe_reason'), 'unread': c['network'].get('unread') and {k: c['network']['unread'][k] for k in ('en', 'zh')}, 'hname': c['network'].get('height_name'), 'own': c['network'].get('source_kind'), 'check': xchk},
        'timeline': [{'date': m.get('date'), 'type': m['type'], 'grade': m.get('grade', 'primary'), 'en': m['name'].replace('`', ''), 'zh': (m.get('zh') or '').replace('`', '') or None,
                      'news': m.get('news'), 'url': m.get('source_url'), 'arc': archived(m.get('source_url')), 'checked': bool(m.get('checked')), 'np': m.get('progress') is False, **({'own': False} if m.get('own') is False else {}),
                      'grp': m.get('group'),
                      # 0.7.14 (A8): a mainnet step of a chain whose mainnet has no post-quantum signatures yet is a plan, and is tagged "Planned";
                      # 0.7.30: never one whose own status says it is live (contract-level checks on Stellar and X Layer, a mainnet's launch)
                      'plan': m['type'] == 'mainnet' and c['stage'] < 4 and not LIVE_STATUS.match((m.get('status') or {}).get('en') or ''),
                      # 0.7.61: what opens under a row is what its sentence does not say; `who`: the languages whose sentence names who says it
                      **AGAIN.rest(dict(m, en=m['name'].replace('`', ''), zh=(m.get('zh') or '').replace('`', ''))), **({'who': w} if m.get('grade') == 'official' and (w := AGAIN.said_by(m.get('news'))) else {}),
                      **({'by3': 1} if m.get('type') == 'thirdparty' else {})}  # the maker of a product on this chain said it, not the project: the tag says so
                     for m in c.get('milestones', []) if m.get('verified', True) and m.get('pq') != 'none'],
        'closed': [{'date': x.get('date'), 'en': x['name'], 'zh': x.get('zh'), 'url': x.get('url')} for x in c.get('closed_unmerged') or []],
        'nothing': ours['nothing'], 'tool': c.get('pq_tool'), 'ht': 1 if c['stage'] == 4 and ANS.has_tool(c.get('pq_tool')) else 0,  # a wallet or command a holder can switch with (the milestones' three groups)
       
        'unverified': c.get('unverified', []),
        'sources': [dict(s, who=PV.who(s['url'])) for s in srcs],
        'proves': [{**{k: r[k] for k in ('g', 'en', 'zh')}, 'u': [at[u] for u in r['urls'] if u in at]} for r in proves if any(u in at for u in r['urls'])],
        'flags': evidence_flags(c, schemes(c), block, xchk, rank),
        'supply': c.get('supply'),
        'intro': c.get('intro'), 'intro_sources': c.get('intro_sources') or [],
        'algo_note': c.get('algo_note'),
        'history': stage_history(c, hist) if hist else [],
        # added after the first release: the date it was first listed (drives the NEW badge for 14 days); None for the first release's chains
        'listed': None if LST.is_watch(c) else ((lambda d: None if d == hist['first_default']['date'] else d)(hist['first'].get(c['id'], hist['first_default'])['date']) if hist else None),  # a chain pending listing is not newly listed
        'hold': holder_lines(c, holders) if holders is not None else None,
        'sigl': {lang: SGL.line(c, (holders or {}).get(c['id']) or {}, lang) for lang in ('en', 'zh')},  # what it signs with, from its signature table
        'sigi': {lang: SGL.items(c, (holders or {}).get(c['id']) or {}, lang) for lang in ('en', 'zh')},
        'sigc': {lang: SGL.card(c, (holders or {}).get(c['id']) or {}, lang) for lang in ('en', 'zh')},
        'sgg': sgg, 'sgn': SB.options(sgg), **({'pr': SB.needs(c), 'pair_rule': c['pair_rule']} if c.get('pair_rule') else {}), **({'sgm': SB.maths(sgg)} if SB.maths(sgg) else {}), 'sgt': {lang: SB.say(sgg, lang) for lang in ('en', 'zh')},  # how many signatures one payment carries (scripts/signed_by.py)
    }


def evidence_flags(c, sch, block, xchk, rank):
    """Where the evidence behind a stage 4 or 5 rating stops, shown beside the stage (the stage itself is not changed):
    the project's own construction, a variant no outside body has reviewed, no audit found, or network data that
    has no independent source (outside the top TOP_N)."""
    if c['stage'] < 4:
        return []
    sts = {st for _, st in sch}
    f = [k for k in ('custom', 'var') if k in sts]
    if (STEPS.audit_of(c, STEPS.load()['chains'].get(c['id'], {})) or {}).get('value') == 'none_found':
        f.append('noaudit')
    # only outside the top TOP_N: the largest chains have many independent explorers even where we read the foundation's endpoint
    independent = (block.get('ok') and c['network'].get('source_kind') == 'community') or bool(xchk and xchk.get('ok'))
    if rank is None and not independent:
        f.append('projdata')
    return f


def min_css(css):
    """A small, safe CSS minifier: drops comments and the whitespace around punctuation (the stylesheet blocks the first paint)."""
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    css = re.sub(r'\s+', ' ', css)
    css = re.sub(r'\s*([{};,>])\s*', r'\1', css)
    css = re.sub(r':\s+', ':', css)
    return css.replace(';}', '}').strip() + '\n'


def css_blocks(css):
    """Split minified CSS into top-level blocks: (prelude, body). An at-rule's body is itself CSS."""
    out, i, n = [], 0, len(css)
    while i < n:
        j = css.find('{', i)
        if j < 0:
            break
        depth, k = 1, j + 1
        while depth and k < n:
            depth += {'{': 1, '}': -1}.get(css[k], 0)
            k += 1
        out.append((css[i:j].strip(), css[j + 1:k - 1]))
        i = k
    return out


def split_top(sel):
    """Split a selector list on commas that are not inside parentheses."""
    parts, depth, cur = [], 0, ''
    for ch in sel:
        depth += {'(': 1, ')': -1}.get(ch, 0)
        if ch == ',' and not depth:
            parts.append(cur)
            cur = ''
        else:
            cur += ch
    return parts + [cur]


# how much of a page's HTML counts as its first screen (on the home page: the answer, the figures and the first two charts)
# 0.7.44: a page has the rules for all of itself in its head, not only for its first 26,000 characters: with those alone the part below stood there
# without its looks until the stylesheet came, and the page then changed its height (the home page by 1,600 px, a chain's by 500). It costs 2 to 5 KB a page,
# compressed. What the reader has to do something for first (SHUT, a pointer's looks) still waits for the stylesheet.
# classes the script adds before or right after the first paint; pq-hold and pq-cv are set on <html> by the early script in
# the page head, so their rules (the page held hidden until the reader's place is back) must be in the inline style: Firefox
# can lay out and paint before the full stylesheet arrives, and then showed the top for a frame (12-10, CI Firefox)
RUNTIME_CLASSES = {'js', 'anim', 'in', 'enter', 'open', 'act', 'pinned', 'later', 'pq-hold', 'pq-cv', 'q-wait', 'q-h1'}


def sel_needs(sel):
    """The classes, ids and element names a selector needs; negations and pseudo-classes need nothing."""
    s = sel
    while True:
        t = re.sub(r'::?[\w-]+\([^()]*\)', '', s)
        if t == s:
            break
        s = t
    s = re.sub(r'\[[^\]]*\]', '', s)
    s = re.sub(r'::?[\w-]+', '', s)
    need = {('.', m) for m in re.findall(r'\.([\w-]+)', s)} | {('#', m) for m in re.findall(r'#([\w-]+)', s)}
    need |= {('t', m.lower()) for m in re.findall(r'(?:^|[\s>+~(])([a-zA-Z][a-zA-Z0-9]*)', s)}
    return need


# What the page holds closed until a reader presses something (the Share panel and the sort list, both `hidden`): no first paint shows them, so their
# looks wait for the full stylesheet, as the search window's do (0.7.43: 3.5 KB of the home page's inline style).
SHUT = re.compile(r'\.(?:share-pop|sp-[\w-]+|dd-list)\b')


def critical_css(css, first_html):
    """The rules a page can use before anything is pressed: every selector whose classes, ids and elements all occur in first_html, the page's own.
    The full stylesheet still loads (without blocking the first paint) and covers everything else, the looks under a pointer among it
    (0.7.31: :hover and :active are 2.5 KB that nothing on the first paint can show)."""
    have = {('.', c) for v in re.findall(r'class="?((?<=")[^"]*|[^\s">]+)', first_html) for c in v.split()}  # class=grp too: the list's headings are written without quotes, and stood 14 px too high until 0.7.44
    have |= {('.', c) for c in RUNTIME_CLASSES}
    have |= {('#', i) for i in re.findall(r'id="([^"]*)"', first_html)}
    have |= {('t', t.lower()) for t in re.findall(r'<([a-zA-Z][a-zA-Z0-9]*)', first_html)} | {('t', 'html'), ('t', 'body')}

    def walk(text):
        out = []
        for pre, body in css_blocks(text):
            if pre.startswith(('@media', '@supports', '@layer')):
                inner = walk(body)
                if inner:
                    out.append(f'{pre}{{{inner}}}')
            elif pre.startswith('@'):
                out.append(f'{pre}{{{body}}}')
            else:
                keep = [x for x in split_top(pre) if not re.search(r':(?:hover|active)\b', x) and not SHUT.search(x) and sel_needs(x) <= have]
                if keep:
                    out.append(f'{",".join(keep)}{{{body}}}')
        return ''.join(out)
    crit = walk(css)
    for name in set(re.findall(r'@keyframes ([\w-]+)\{', crit)):  # a movement that no rule kept here names
        if not re.search(r'animation[\w-]*:[^;}]*(?<![\w-])' + re.escape(name) + r'(?![\w-])', crit):
            crit = ''.join(f'{pre}{{{body}}}' for pre, body in css_blocks(crit) if pre != f'@keyframes {name}')
    while True:  # a color or size named (--x) that no rule kept here and nothing in the first screen asks for waits for the full stylesheet too (0.7.32)
        used = set(re.findall(r'var\((--[\w-]+)', crit + first_html))
        less = re.sub(r'(?<=[{;])(--[\w-]+):[^;{}]*(;|(?=\}))', lambda m: m.group(0) if m.group(1) in used else '', crit)
        if less == crit:
            return crit
        crit = less


def css_in(css, lang):
    """The stylesheet without what only the other language's pages can match (:lang(zh) on an English page), for the first screen's
    inline style (0.7.32: the Chinese type rules cost an English page nothing). The full stylesheet still holds both."""
    other = re.compile(r'(?<!:not\():lang\(' + ('en' if lang == 'zh' else 'zh') + r'\)')
    out = []
    for pre, body in css_blocks(css):
        if pre.startswith(('@media', '@supports', '@layer')):
            out.append(f'{pre}{{{css_in(body, lang)}}}')
        elif pre.startswith('@'):
            out.append(f'{pre}{{{body}}}')
        else:
            keep = [x for x in split_top(pre) if not other.search(x)]
            if keep:
                out.append(f'{",".join(keep)}{{{body}}}')
    return ''.join(out)


def unwhole(x):
    """HTML without the spans that only keep a number, a day or a range of days on one line; the last holds two days, each in a span of its own"""
    for _ in range(2):
        x = re.sub(r'<span class="nb-w(?: dy)?">([^<]*)</span>', r'\1', x)
    return x


def shown_text(fragment):
    """A piece of a rendered page as the reader sees it: tags dropped (an inline tag adds no space: "<b>No.</b> There"),
    the (i) note buttons left out, entities decoded and runs of whitespace made one space."""
    body = re.sub(r'<span class="term i"[^>]*>.*?</span>', '', fragment, flags=re.S)  # the (i) note buttons
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', body))).strip()


def page_lead(app_html):
    """The intro paragraph a page shows under its heading (marked data-desc in app.js), as plain text, or '' when the page
    has none. The page's meta, Open Graph and JSON-LD descriptions are cut from it, so they always say what the page says."""
    m = re.search(r'<p\b[^>]*\bdata-desc\b[^>]*>(.*?)</p>', app_html, re.S)
    return shown_text(m.group(1)) if m else ''


OG_DESC_MAX = 200  # X cuts og:description and twitter:description after 200 characters
DESC_MAX = {'en': 160, 'zh': 90}  # what a search result shows of a description, about; Chinese characters are wider
# A cut sentence never ends on a word that leads into what was cut off (DANGLE), and what is cut off never starts with a word
# that qualifies what came before (QUALIFY: "a hybrid of Ed25519 | and ML-DSA", "hide the key | until it is spent"), so the
# part kept does not say more than the whole sentence does.
QUALIFY = {'en': set('and or nor but plus with without until unless except only not no than if while although though yet since because'.split()),
           'zh': ('加', '和', '与', '及', '或', '但', '而', '并', '且', '只', '仅', '除', '不', '没', '未', '直到', '才', '都', '也', '还')}
DANGLE = {'en': QUALIFY['en'] | set('a an as at by for from in into of on the to is are was were can its their that which who whose via'.split()),
          'zh': set('的在把被用以将对从向由是为给到于') | {w for w in QUALIFY['zh'] if len(w) == 1}}
NUMBER = re.compile(r'[(（]?\d[\d.,:-]*[)）%]?')  # 42, 3,428,143, 29.4, 2026-10-26
BRACKETS = (('(', ')'), ('（', '）'), ('“', '”'), ('「', '」'))


def fit_text(text, room, lang):
    """As much of text as fits in room characters without cutting a word or saying more than the text does: whole sentences
    while they fit; else the first sentence cut at a clause mark (when that keeps at least half of the room) or a space (in
    Chinese, the space beside a Latin-script name), never beside a number ("26 Oct 2026", "version 42" stay whole), inside a
    bracket or quote, after a word in DANGLE or before one in QUALIFY, ending in "…". A semicolon, colon or dash is preferred
    when it keeps half of the room, a comma or bracket when it keeps four fifths. '' when too little would be left."""
    text = re.sub(r'\s+', ' ', text).strip()
    if len(text) <= room:
        return text
    zh = lang == 'zh'
    parts = re.split(r'(?<=[。！？])' if zh else r'(?<=[.!?])\s+(?=[A-Z0-9"“(])', text)
    out = ''
    for p in parts:
        nxt = out + ('' if zh or not out else ' ') + p
        if len(nxt) > room:
            break
        out = nxt
    if out:
        return out
    first, room = parts[0], room - 1  # one character for the "…"

    def ok(i):
        kept, rest = first[:i].rstrip(' ,;:—，；：、'), first[i:].lstrip(' ,;:—，；：、')
        last = kept[-1:] if zh else (kept.split(' ')[-1].lower() if kept else '')
        nxt = rest if zh else (re.split(r'[\s,;:]', rest)[0].lower() if rest else '')
        return (len(kept) >= (5 if zh else 20) and all(kept.count(o) == kept.count(c) for o, c in BRACKETS)
                and last not in DANGLE[lang] and not (nxt.startswith(QUALIFY['zh']) if zh else nxt in QUALIFY['en']))
    at = lambda rx: [m.start() for m in re.finditer(rx, first) if m.start() <= room and ok(m.start())]
    strong, weak = at(r'[；：—]' if zh else r'[;:](?= )| —'), at(r'[，、（]' if zh else r',(?= )| \(')
    space = [i for i in at(' ') if not NUMBER.fullmatch(first[:i].split(' ')[-1]) and not NUMBER.fullmatch(first[i + 1:].split(' ')[0])]
    pos = max([i for i in strong if i >= room / 2] + [i for i in weak if i >= room * 0.8] or strong + weak + space, default=0)
    return first[:pos].rstrip(' ,;:—，；：、') + '…' if pos else ''


# 0.7.18: the search description (meta name="description") is 110 to 160 characters in English and 50 to 90 in Chinese (what
# Bing and Google show; Bing calls shorter ones too short). og:description and twitter:description are the same text (validate.py --site); the
# structured data keeps the page's intro. A longer intro gives its whole sentences that fit; a shorter one gets the sentences below added,
# most specific first, each only if it still fits. Every sentence says only what the page or the data already says.
META_RANGE = {'en': (110, 160), 'zh': (50, 90)}
META_TAILS = {  # page type -> (English, Chinese) sentences; {d} is the data date
    'designers/': ('Every submission links to its source.', '每项提交都附出处链接。'),
    'designers/*': ('Rounds and sources are listed, checked {d}.', '页面列出各项提交的轮次和出处，最近核对 {d}。'),
    'changes/': ('Newest first, by chain.', '新的在前，写明是哪条链。'),
    'changes/*': ('Each row names the chain and the change.', '每行写明是哪条链、改了什么。'),
    'compare/': ('Pick chains to compare their stage, whether holders can use post-quantum signatures today, and the scheme.',
                 '选链对比阶段、持币人今天能不能用抗量子签名，以及用的什么方案。'),
    'edge-cases/': ('Kaspa, Solana, Starknet and others: the stage each is at and what is still missing.',
                    'Kaspa、Solana、Starknet 等链：现在在第几阶段，还差什么。'),
    'fix/': ('Use it to correct a fact or report a missing one on any chain page.', '用这张表单更正某条链上的错误，或补上缺漏的事实。'),
    'listing/': ('The three tests, what is declined, and what happens after you submit.', '三项检验怎么算过、哪些直接拒绝、提交之后怎样，都写在这页。'),
    'method/': ('Stages run from 0, no public work, to 5, mainnet default, each tied to a source.',
                '阶段从 0（暂无公开进展）到 5（主网默认），每个阶段都对应出处。'),
}
META_GENERIC = (('Data as of {d}.', '数据截至 {d}。'),)
META_LEADS = {  # a page whose intro says nothing on its own: this sentence goes first
    'make/': ('Make a share image of any chain or chart, with text ready to post.', '给任意一条链或图表做一张分享图，配好可以直接发的文字。'),
}



def own_description(lang, rel):
    """0.7.56 (the SEO page's wording): what a searcher reads for the posts page and the months of Updates, where the page's own first line
    explains how the entries are counted; '' for every other page."""
    if rel == 'x/':
        return ('各条链的官方账号和核心人物在 X 上怎么说抗量子计划，写明日期，附原帖链接。' if lang == 'zh' else
                'What each project’s official account and core people have said on X about post-quantum signatures, with the date and a link to each post.')
    m = re.fullmatch(r'changes/(\d{4})-(\d{2})/', rel)
    if not m:
        return ''
    return (f'{m[1]} 年 {int(m[2])} 月各条链在抗量子上做了什么、说了什么：上线、测试网、提案，新的在前，附出处。' if lang == 'zh' else
            f'What blockchains did and said about post-quantum signatures in {calendar.month_name[int(m[2])]} {m[1]}: launches, testnets and proposals, newest first, with sources.')


def meta_description(desc, lang, rel, asof):
    """The page's search description: its intro cut to whole sentences if over the range, then given the sentences of
    META_TAILS (for its page type) and META_GENERIC, each only while the result stays within the range."""
    lo, hi = META_RANGE[lang]
    if rel.startswith('chains/'):  # a chain page's description is its answer card's own words, the same as its share text (chain_desc)
        return desc
    i = 0 if lang == 'en' else 1
    if rel in META_LEADS:
        desc = META_LEADS[rel][i] + ('' if lang == 'zh' else ' ') + desc
    if len(desc) > hi:
        cut = fit_text(desc, hi, lang)
        if cut and not cut.endswith('…'):
            desc = cut
    key = rel if rel in META_TAILS else next((k for k in META_TAILS if k.endswith('/*') and rel.startswith(k[:-1]) and rel != k[:-1]), None)
    for t in ([META_TAILS[key][i]] if key else []) + [g[i] for g in META_GENERIC]:
        if len(desc) >= lo:
            break
        add = t.format(d=asof)
        nxt = desc + ('' if lang == 'zh' else ' ') + add
        if len(nxt) <= hi:
            desc = nxt
    return desc


def chain_date(v):
    """The one date a chain page is dated by: "Data checked" in its header, the day a person last checked its claims against
    their sources (last_reviewed in data/chains.json). Its search description, its structured data (dateModified) and its
    share card all give this date."""
    return v['reviewed']


def stage_line(v, lang):
    """Where a chain stands, in one sentence: the number and the name of its stage."""
    s = v['stage']
    if LST.is_watch_view(v):
        return ANS.PENDING[lang]
    return f'走到第 {s} 阶段（0–5）：{STAGE_NAMES["zh"][s]}。' if lang == 'zh' else f'Stage {s} on the 0–5 scale: {STAGE_NAMES["en"][s]}.'


def chain_desc(v, lang, card):
    """A chain page's search description and link-preview text (the SEO page's wording, 26 December 2026): the stage with the day it was checked
    (scripts/lang_purity.py reads that date), whether mainnet has a quantum-resistant signature, which and since when, then what the chain signs
    with. Keys on broken parameters that are still accepted are always named: "stage 5" alone would hide them."""
    zh, s, d = lang == 'zh', v['stage'], chain_date(v)
    name, gap = ANS.full_name(v, lang), '' if zh else ' '
    out = (f'{name}{"" if name[-1] == "）" else " "}在第 {s} 阶段（0–5），{STAGE_NAMES["zh"][s]}，最近核对 {d}。' if zh else
           f'{name}: stage {s} (0–5), {STAGE_NAMES["en"][s].lower()} (last checked {d}).')
    by = lambda *roles: [r for r in v.get('sig_sets') or [] if r['role'] in roles]
    if s < 4:
        none = '主网上的抗量子签名：没有。' if zh else 'Quantum-resistant signatures on mainnet: none.'
        now = next((t for k, t in v['sigi'][lang] if k == SGL.LABEL['classic'][0 if zh else 1]), '')  # what accounts sign with today, in the page's words
        now = [now, re.sub(r'\s*[(（][^)）]*[)）]', '', now)]  # whole, or without the curves where the whole has no room
        ways = [f'账户现用 {x}。' for x in now] if zh else [f'{w} {x}.' for x in now for w in ('Accounts sign with', 'Signed with')]
        room = DESC_MAX[lang] - len(out) - len(none) - 2 * len(gap)
        more = [none] + ([next((t for t in ways if len(t) <= room), ways[-1])] if now[0] else [])
    else:
        live = by('default', 'selectable')
        proof, xs = all(r.get('family') == 'notsig' for r in live), SGL.names(live, lang)
        day = (v['since'] or {}).get('date')
        def says(k, bare=False, day=day):  # the first k signatures by name and how many more there are
            ys = [re.sub(r'\s*\(.*?\)| as a pair| together| [两\d] ?个一起签', '', x) for x in xs[:k]] if bare else xs[:k]
            what = SGL.join(ys + ([f'另外 {len(xs) - k} 种' if zh else f'{len(xs) - k} more'] if k < len(xs) else []), lang)
            return (f"抗量子{'证明' if proof else '签名'}：{what}{f'，{day} 起' if day else ''}。".replace(' (', '（').replace(')', '）') if zh else
                    f"Quantum-resistant {'proof' if proof else 'signature'}{'' if len(xs) == 1 else 's'}: {what}{f', since {say_date(day, lang)}' if day else ''}.")
        room = DESC_MAX[lang] - len(out) - len(gap)
        more = [next((t for t in (says(k, b) for b in (False, True) for k in range(len(xs), 0, -1)) if len(t) <= room), says(len(xs) if len(xs) < 3 else 1, True, None))]  # a row too long to fit whole is shortened, never left out
        for r in by('legacy'):
            y = (r.get('break') or {}).get('date', '')[:4]
            if y:
                more.insert(0, f'链上仍接受 {SGL.name(r)} 旧密钥，{y} 年已被公开攻破。' if zh else f'Old {SGL.name(r)} keys, publicly broken in {y}, are still accepted.')
    for n, text in enumerate(more + [card['rows'][k][1] for k in ('ha-next', 'ha-plan') if k in card['rows']]):
        if n >= len(more) and len(out) >= META_RANGE[lang][0]:
            break
        t = fit_text(text, DESC_MAX[lang] - len(out) - len(gap), lang)
        if t and not t.endswith('…'):
            out += gap + t
    if len(out) < META_RANGE[lang][0]:
        out += gap + ('每条都附日期和出处。' if zh else 'Every entry has its date and source.')
    return out


def chain_card(app_html, where):
    """What a rendered chain page says at its top, as the reader sees it: the heading, and each of its sections as {id: (heading, text)}: where
    it stands (ha-plan), the signatures it uses (ha-sig), what comes next (ha-next, only where there is something). The page's structured data
    and description are cut from these, so they say only what the page shows. A source link is not part of a text."""
    part = lambda rx, x: (lambda m: m.group(1) if m else '')(re.search(rx, x, re.S))
    drop = lambda x: re.sub(r'<a class="wy-a"[^>]*>.*?</a>|<a href="[^"]*" target="_blank"[^>]*>.*?</a>|<b class="wy-here">.*?</b>', '', x, flags=re.S)
    clean = lambda x: shown_text(drop(x))
    q = shown_text(part(r'<h1[^>]*>(.*?)</h1>', app_html))
    zh = bool(re.search(r'[\u4e00-\u9fff]', q))
    stop = lambda x: x + ('' if re.search(r'[.!?。！？]$', x) else '。' if zh else '.')
    # the day stands before its sentence as a mark of its own; read as one text it needs a colon
    colon = lambda x: re.sub(r'<span class="wy-d">(?:<span class="term[^>]*>)?([^<]*)(?:</span>)?</span>(?=\s*[^\s<])', lambda m: m[1] + ('：' if zh else ':'),
                             unwhole(x), count=1)
    lines = lambda x: ('' if zh else ' ').join(stop(clean(y)) for y in re.findall(r'<p class="wy-t">(.*?)</p>', x, re.S) or [x])  # two target days, two sentences
    tidy = lambda x: re.sub(r'：\s+', '：', x)
    # a cell of several lines is several sentences; its line of sources is links (0.7.63: "No audit found The project's page says ..." was one)
    cell = lambda x: ('' if zh else ' ').join(stop(t) for t in (clean(y) for y in re.sub(r'<span class="note-small">.*?</span>', '', x, flags=re.S).split('<br>')) if t)
    rows = {}
    for sid, body in re.findall(r'<section class="(?:steps|hs)" id="([^"]*)">(.*?)</section>', app_html, re.S):
        out = []
        if sid == 'ha-plan':  # "since launch, 18 Jun 2018" begins a sentence here
            now = stop(tidy(clean(colon(part(r'<li class="wy-s now[^>]*>.*?<div class="wy-b">(.*?)</div></li>', body)))))
            out.append(now[:1].upper() + now[1:])
        out += [stop(clean(x)) for x in re.findall(r'<p class="hs-k">(.*?)</p>', body, re.S)]
        out += [f"{shown_text(k)}{'：' if zh else ': '}{cell(x)}" for k, x in re.findall(r'<div><dt>(.*?)</dt><dd>(.*?)</dd></div>', part(r'<dl class="hs-f">(.*?)</dl>', body), re.S)]
        out += [f"{shown_text(k)}{'：' if zh else ': '}{stop(clean(x))}" for k, x in re.findall(r'<tr><th scope="row">(.*?)</th><td>(.*?)</td></tr>', part(r'<table class="pt-t">(.*?)</table>', body), re.S)]
        out += [stop(tidy(clean(colon(x)))) for x in re.findall(r'<li>(.*?)</li>', part(r'<ul class="calls">(.*?)</ul>', body), re.S)]
        out += [f"{shown_text(k)}{'：' if zh else ': '}{lines(x)}" for k, x in re.findall(r'<dt>(.*?)</dt><dd>(.*?)</dd>', part(r'<ol class="wys">(.*?)</ol>', body), re.S)] if sid == 'ha-next' else []
        rows[sid] = (shown_text(re.sub(r'<span class="term i".*?</span>', '', part(r'<h2>(.*?)</h2>', body), flags=re.S)), '\n'.join(x for x in out if x.strip('。.')))
    if not (q and {'ha-plan', 'ha-sig'} <= set(rows)):
        sys.exit(f'/{where}: the rendered page has no heading (h1), steps (section.steps) and signatures (section.hs) in '
                 'renderChain, scripts/site/app.js; the page description and structured data are cut from them')
    return {'q': q, 'rows': rows}


def chain_ld(v, nm, lang, card, url, home):
    """A chain page's structured data: its place under the home page (BreadcrumbList), and the questions it answers (FAQPage),
    each answered in the page's own words: what stage it is at (citing the source of its stage), which signatures it uses, what comes next."""
    crumbs = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': TEXT[lang]['brand'], 'item': home},
        {'@type': 'ListItem', 'position': 2, 'name': nm, 'item': url}]}
    one = lambda a: a.replace('\n', '' if lang == 'zh' else ' ')
    ask = {'ha-plan': (f'What stage is {nm} at?', '抗量子走到第几阶段？'), 'ha-sig': (f'Which signatures does {nm} use?', '用什么签名？'),
           'ha-parts': (f'Which parts of {nm} are post-quantum?', '哪些部位用了抗量子方案？'),
           'ha-next': (f'What comes next for {nm}?', '下一步是什么，官方给了什么日期？')}
    q = lambda sid: ask[sid][0] if lang == 'en' else f"{nm}{' ' if nm[-1].isascii() else ''}{ask[sid][1]}"
    qa = [(q(sid), one(f"{stage_line(v, lang)}\n{a}" if sid == 'ha-plan' else a), v['basis_src'] if sid == 'ha-plan' else None) for sid, (h, a) in card['rows'].items() if a]
    faq = {'@context': 'https://schema.org', '@type': 'FAQPage', 'inLanguage': 'zh-Hans' if lang == 'zh' else 'en',
           'dateModified': chain_date(v), 'url': url,
           'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': dict({'@type': 'Answer', 'text': a}, **({'citation': c} if c else {}))}
                          for q, a, c in qa]}
    return [crumbs, faq]


OG_IMAGE = {'en': 'og.png', 'zh': 'og-zh.png'}  # scripts/og_image.py renders both
PAGES_DIR = 'data/pages'  # text pages (how to use the data, edge cases, ...): one JSON file each, built only when the file exists
PAGE_GROUPS = ('research', 'about')
PAGE_FOOT = ('', 'about', 'data', 'cite', 'none')  # none: how we judge, not what a holder asks; one link, on the method page.
# footer column: the menu group's own by default


# Every data version keeps its data files for good in archive/v/<version>/ (scripts/archive.py); the first version of each month,
# and every version up to SA.LAST_ON_SITE, also keeps its pictures: the charts and chain cards with our credit and an ID printed on
# them. A version with pictures has its page at /v/<version>/; the address of any other leads to /verify/, which names its data
# files (version_stub). docs/archive.md has the rule and the sizes.
ARCHIVE = ROOT / 'archive' / 'v'
CHART_IDS = {'fig-stages': 'C01', 'fig-since': 'C02', 'fig-months': 'C03', 'fig-years': 'C04', 'fig-algo': 'C06'}


def data_version(version):
    """0.5.0 -> 0.5 (as the footer shows it); a patch release keeps its third number: 0.5.1."""
    parts = version.split('.')
    return '.'.join(parts[:2]) if len(parts) < 3 or parts[2] == '0' else version


def shot_fingerprint(views, months, with_top=True):
    """Everything the archived charts draw, so the build can tell whether they still match the data. The daily patrol's
    fields (rank order, blocks, releases, commits) are not in it: C01 draws which chains are in the top and their stages,
    not their order. The chain cards have their own fingerprint (card_fingerprint). with_top=False leaves out which chains
    are in the top (a patrol run can move a coin out of it): archive.py --check fails only when that one changes."""
    top = [v for v in views if v['rank'] is not None]
    since = sorted((v for v in views if v['stage'] >= 4 and v['since']), key=lambda v: (v['since']['date'], v['name']))
    doc = {'top': sorted((v['id'], v['stage']) for v in top) if with_top else None,
           'since': [(v['since']['date'], v['id'], v['stage'], v['since']['grade'], v['category']) for v in since],
           'undated': sorted(v['id'] for v in views if v['stage'] >= 4 and not v['since']),
           'months': months['months'],
           'algo': [(v['id'], v['stage'], v['sfam']) for v in views]}
    return hashlib.sha256(json.dumps(doc, sort_keys=True, ensure_ascii=False, default=str).encode('utf-8')).hexdigest()[:16]


def card_fingerprint(views):
    """Only what a chain card shows (name, ticker, stage, check date, logo), so the daily patrol (ranks, blocks,
    releases, commits) never takes a chain page's own card away; a new stage or review date does (0.7.4, 12-09)."""
    doc = sorted((v['id'], v['name'], v['zh_name'], v.get('ticker'), v['stage'], v['reviewed'], bool(v['icon'])) for v in views)
    return hashlib.sha256(json.dumps(doc, ensure_ascii=False, default=str).encode('utf-8')).hexdigest()[:16]


_ARC = None


def archived(url):
    """The Wayback Machine snapshot of a source page recorded in data/source-archive.json (scripts/source_archive.py), as
    {u, d}, or None: a chain page shows "Archived" beside a source only when there is one (§6.6, 12-09)."""
    global _ARC
    if _ARC is None:
        _ARC = (load('data/source-archive.json', None) or {}).get('snapshots', {})
    s = _ARC.get(url) if url else None
    return {'u': s['snapshot'], 'd': s['date']} if s and s['snapshot'].startswith('https://web.archive.org/web/') else None


def matching_shots(cur, fp, cfp, sfp=None):
    """The archived images of the current data version that still match the data. Charts and chain cards match
    separately: a chart change leaves the cards in place, and the other way round. When only the daily ranks moved a
    coin into or out of the top (sfp, the fingerprint without the top, still matches), only C01 is left out: it is the
    one chart that draws which chains are in the top."""
    if not cur:
        return None
    full = cur['fingerprint'] == fp
    stable = full or (sfp is not None and cur.get('stable_fingerprint') == sfp)

    def keep(f):
        if f.startswith('cards/'):
            return cur.get('cards_fingerprint') == cfp
        return full or (stable and f != 'C01')
    files = [f for f in cur['files'] if keep(f)]
    return {'v': cur['version'], 'date': cur['date'], 'files': files} if files else None


def release_days():
    """{version: the day it went out}, from the headings of CHANGELOG.md: the one day /verify/ and the Updates page give a version. (0.7.40: an
    archive carries the day its data was frozen and an issue the day its facts were written, so 0.7.31 stood at 22 and at 23 December.)"""
    return {v: datetime.strptime(d, '%B %d, %Y').date().isoformat()
            for v, d in re.findall(r'(?m)^## (\d+\.\d+\.\d+) — (\w+ \d+, \d{4})$', (ROOT / 'CHANGELOG.md').read_text(encoding='utf-8'))}


def archives():
    """The archived versions, oldest first: each folder's manifest.json (written by scripts/archive.py)."""
    out, days = [], release_days()
    for m in ARCHIVE.glob('*/manifest.json') if ARCHIVE.exists() else []:
        a = json.loads(m.read_text(encoding='utf-8'))
        out.append({**a, 'date': days.get(a['version'], a['date'])})
    return sorted(out, key=lambda a: [int(x) for x in a['version'].split('.')])


def has_pictures(a):
    """Whether an archived version (its manifest) keeps its pictures; every version up to 0.7.32 does."""
    return a.get('pictures', True)


def chart_files(names):
    """The files the share menus offer for these charts, for a version read in the repository: always the newest, at one address."""
    return [f'charts/{n}{s}.{x}' for n in names if not n.startswith('cards/') for s in ('', '-zh') for x in ('png', 'svg')]


def seen_files():
    """The pictures the Share panels of the charts give: each chart as the reader has it on the screen, by night and by day and in every range of its
    own (seenURL in scripts/site/app.js), drawn at each deploy (scripts/archive.py draw_seen)."""
    names = [n + r for i, n in CHART_IDS.items() for r in (('-all', '-y2', '-m3') if i == 'fig-months' else ('',))]
    return [f'shots/{n}-{t}{s}.{x}' for n in names for t in ('dark', 'light') for s in ('', '-zh') for x in ('png', 'svg')]


# 0.7.44: a page that only leads on (a share address, an address that moved) hands over where the reader came from. The page it opens saw our own
# site as the referrer and no ?via=, so a visit from a shared link was counted nowhere. The same places as arrivals() in scripts/site/app.js,
# which counts the visit once and takes ?via= off the address again; tests/e2e/arrivals.spec.js opens every kind of these pages from each place.
VIA = json.loads(re.search(r'^const VIA = (\[.*?\]);$', (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8'), re.M).group(1))  # the one list
LEAD_ON = ("(function(t){var v=new URLSearchParams(location.search).get('via'),r='';try{r=new URL(document.referrer).hostname}catch(e){}"
           f"if(!/^({'|'.join(VIA)})$/.test(v))v="
           "/(^|\\.)(linkedin\\.com|lnkd\\.in|com\\.linkedin\\.android)$/.test(r)?'linkedin':"
           "/(^|\\.)(t\\.co|x\\.com|twitter\\.com)$/.test(r)?'x':/(^|\\.)(t\\.me|telegram\\.org|telegram\\.me)$/.test(r)?'tg':'';"
           "var u=new URL(t,location.href);if(v)u.searchParams.set('via',v);location.replace(u.href)})")


# the size chart: the family and the dot picked when it was shared (?family=hash-based) are picked again where the link leads (0.7.60)
FAMILY_ON = "['family','point'].forEach(function(k){var f=new URLSearchParams(location.search).get(k);if(/^[a-z0-9-]{1,60}$/.test(f||''))u.hash=(/^#v\\?/.test(u.hash)?u.hash+'&':'#v?')+k+'='+f});"


def lead_on(to, family=False):
    code = LEAD_ON.replace('if(v)u.', FAMILY_ON + 'if(v)u.') if family else LEAD_ON
    return f'<script>{code}({json.dumps(to)});</script>'


def moved_page(lang, to, title, line, canonical=None):
    """A page that only leads to another one: by script, so ?via= and the place the reader came from go along; without scripts by a refresh."""
    return (f'<!doctype html><html lang="{"zh-Hans" if lang == "zh" else "en"}"><head><meta charset="utf-8"><meta name="robots" content="noindex">'
            f'<noscript><meta http-equiv="refresh" content="0; url={to}"></noscript><link rel="canonical" href="{ORIGIN + (canonical or to)}"><title>{title}</title>{lead_on(to)}</head>'
            f'<body><p>{line}</p></body></html>\n')


def version_stub(lang, version, verify):
    """/v/<version>/ of a version without pictures: it leads to /verify/ (`verify`: its path), which names the version's data files."""
    to = f'{verify}?id=v{version}'
    line = f'数据版本 v{version} 的数据文件' if lang == 'zh' else f'The data files of data version v{version}'
    return moved_page(lang, to, f'v{version}', f'<a href="{to}">{line}</a>', verify)


def verify_rows(archs):
    """What /verify/ knows of each version: its date (d), its picture names (p) and, when it keeps only data, its data files (f).
    p and f are places in one list of name lists: most versions share theirs, and there can be a version a day."""
    lists, rows = [], []

    def at(names):
        if names not in lists:
            lists.append(names)
        return lists.index(names)
    for a in archs:
        rows.append({'v': a['version'], 'd': a['date'], 'p': at(a['files']), **({} if has_pictures(a) else {'f': at(a['data'])})})
    return {'archs': rows, 'lists': lists, 'last_all': SA.LAST_ON_SITE}


def copy_archive(out, archs):
    """Put into out/v/ what the site itself serves of each archived version, as published: every file up to SA.LAST_ON_SITE; of a
    later one its checksums and, with pictures, the PNG of each chart. The rest is read in the repository."""
    for a in archs:
        src, dst = ARCHIVE / a['version'], out / 'v' / a['version']
        if SA.on_site(a['version']):
            shutil.copytree(src, dst, dirs_exist_ok=True, ignore=shutil.ignore_patterns('manifest.json'))
            continue
        dst.mkdir(parents=True, exist_ok=True)
        for f in ['SHA256SUMS'] + ([p.name for p in src.glob('C*.png')] if has_pictures(a) else []):
            shutil.copyfile(src / f, dst / f)


def text_pages():
    """Load data/pages/*.json. Each file: slug, group (menu group), nav/title/desc/lede as {en, zh}, optional updated (YYYY-MM-DD),
    optional tool: "address" with ui (the tool's words; scripts/site/address.js), optional qa: {q: {en, zh}, ids: []} (the question its lede answers, as structured data), optional faq: true (FAQPage structured data, one question per headed section; a section with faq: false is left out),
    and sections: [{id, h: {en, zh} (optional), tl: {en, zh} (optional, a one-line opening under the heading), body: [{p: {en, zh}, label: {en, zh} (optional, a bold run-in lead)} |
    {list: [{en, zh} | {text: {en, zh}, src: [{href, text: {en, zh}}, ...]}, ...], label: {en, zh} (optional), ordered: true (optional, a numbered list: write the items without their numbers)} (src: the sources of that
    one statement, as links after it) | {note: {en, zh}} | {links: [{href: https URL, text: {en, zh}}, ...], label: {en, zh} (optional)}
    (a row of buttons)]}]. A block with faq: true is the section's answer in the FAQPage data, without its label (else the whole body is). lede is optional. "{asof}" in any text becomes the data date, "{top_n}" the market-cap cut (TOP_N)."""
    out = []
    for f in sorted((ROOT / PAGES_DIR).glob('*.json')) if (ROOT / PAGES_DIR).is_dir() else []:
        doc = rules.fill_doc(json.loads(f.read_text(encoding='utf-8')))  # the words of a rule come from data/rules.json
        where = f'{PAGES_DIR}/{f.name}'
        slug = doc.get('slug', '')
        if not re.fullmatch(r'[a-z0-9]+(-[a-z0-9]+)*', slug) or slug in {'chains', 'zh', 'data', 'method', 'about', 'disclaimer', 'x', 'changes',
                                                                          'designers', 'milestones', 'official', 'assets', 'embed', 'badge', 'card', 'notes', 'v', 'verify'}:
            sys.exit(f'{where}: slug must be lowercase words joined by hyphens and not an existing page')
        if doc.get('foot', '') not in PAGE_FOOT:
            sys.exit(f'{where}: foot must be one of {", ".join(PAGE_FOOT[1:])}')
        if doc.get('tool', 'address') not in TOOL_HOSTS:
            sys.exit(f'{where}: tool must be one of {", ".join(TOOL_HOSTS)}')
        if doc.get('group') not in PAGE_GROUPS:
            sys.exit(f'{where}: group must be one of {", ".join(PAGE_GROUPS)}')
        out.append(check_text_doc(doc, where))
    by = {d['slug']: d for d in out}
    if {'questions', 'listing'} <= set(by):
        why = next((s for s in by['questions']['sections'] if s['id'] == 'missing'), None)
        if why:
            why['body'] = who_is_listed(by['listing']) + why['body']
    for sec in by['listing']['sections'] if 'listing' in by else []:  # the rule is one sentence in data/rules.json and a list of three on the page
        sec['body'] = [x for b in sec['body'] for x in (who_is_listed(by['listing'])[1:] if '(1)' in (b.get('p') or {'en': ''})['en'] else [b])]
    return out


def who_is_listed(listing):
    """Which chains are listed, for "Why is a coin not listed?" on /questions/: the paragraph of /listing/ that numbers the kinds of chains we add
    ourselves, as a list, with the sentences around it. 0.7.41: the two pages had a text each, and the question said a small chain needs post-quantum
    signatures on its mainnet, where the rules ask for one step of its own."""
    p = next((b['p'] for s in listing['sections'] for b in s['body'] if 'p' in b and '(1)' in b['p']['en'] and '（1）' in b['p']['zh']), None)
    en = re.fullmatch(r'(?P<lead>[^:]+): \(1\) (.+?); \(2\) (.+?); \(3\) (.+?)\. (?P<rest>.+)', p['en']) if p else None
    zh = re.fullmatch(r'(?P<lead>[^：]+)：（1）(.+?)；（2）(.+?)；（3）(.+?)。(?P<rest>.+)', p['zh']) if p else None
    if not en or not zh:
        sys.exit('data/pages/listing.json: the kinds of chains we add, "(1) ...; (2) ...; (3) ...", are not found; /questions/ takes them from there')
    own = {lang: rules.words('scope-top', lang) for lang in ('en', 'zh')}
    return [{'p': own}, {'label': {'en': en['lead'] + ':', 'zh': zh['lead'] + '：'}, 'list': [{'en': en[i], 'zh': zh[i]} for i in (2, 3, 4)]}, {'p': {'en': en['rest'], 'zh': zh['rest']}}]


# a tool's script is asked for together with app.js and runs before it (async = false keeps the order), so the tool is ready when the page says it is
TOOL_JS = 's.async=false;var t=document.createElement("script");t.async=false;t.src="{src}";t.onerror=function(){pqE("js",t.src)};document.body.appendChild(t);'


def check_table(t, where):
    """A table of a text page (0.7.56): {cols: [{en, zh}], rows: [[cell, ...]]}. A cell is {en, zh}, or {t: {en, zh}} with any of href (where its words
    lead), chain (the mark before them), src (sources after them), sub ({en, zh}, a second line), two ([[heading, words], [heading, words]]: two short lists beside
    each other under them) and id (an anchor for the row; in its first cell)."""
    two = lambda x: isinstance(x, dict) and set(x) == {'en', 'zh'} and x['en'] and x['zh']
    if not {'cols', 'rows'} <= set(t) <= {'cols', 'rows', 'group', 'mute', 'cls', 'fold'} or not t['rows'] or not all(map(two, t['cols'])):
        sys.exit(f'{where}: a table needs cols and rows, each heading in en and zh')
    # 0.7.56: a column that says the same in every row belongs in the sentence above; one that is nearly all "—" is not a column
    for i, h in enumerate(t['cols']):
        said = [json.dumps(r[i], ensure_ascii=False, sort_keys=True) for r in t['rows']]
        if i and len(said) > 2 and (len(set(said)) == 1 or sum('"—"' in x for x in said) * 2 > len(said)):
            sys.exit(f'{where}: the column "{h["en"]}" says one thing in every row, or nothing in most: say it above the table')
    for r in t['rows']:
        if len(r) != len(t['cols']) or not all(two(c) or isinstance(c, dict) and (two(c.get('t')) or c.get('src') and 't' not in c) and set(c) <= {'t', 'href', 'chain', 'src', 'sub', 'id', 'by', 'two'} and two(c.get('sub', {'en': '-', 'zh': '-'})) and all(len(g) == 2 and all(map(two, g)) for g in c.get('two', [])) for c in r):
            sys.exit(f'{where}: a row of the table does not fit its columns: {json.dumps(r, ensure_ascii=False)[:200]}')


def check_text_doc(doc, where, keys=('nav', 'title', 'desc', 'lede')):
    """A text page's titles in both languages, sections of known blocks, and no banned word."""
    for k in keys:
        if k == 'lede' and k not in doc:
            continue
        if not (isinstance(doc.get(k), dict) and doc[k].get('en') and doc[k].get('zh')):
            sys.exit(f'{where}: {k} needs both en and zh')
    for i, sec in enumerate(doc.get('sections') or []):
        if not re.fullmatch(r'[a-z0-9-]+', sec.get('id', '')) or ('h' in sec and not (sec['h'].get('en') and sec['h'].get('zh'))) or not sec.get('body'):
            sys.exit(f'{where}: section {i + 1} needs an id (lowercase, hyphens), a body, and a heading in en and zh if it has one')
        if 'tl' in sec and not (isinstance(sec['tl'], dict) and set(sec['tl']) == {'en', 'zh'} and sec['tl']['en'] and sec['tl']['zh']):
            sys.exit(f'{where}: section {sec["id"]}: tl (the one-line opening under the heading) needs en and zh')
        for b in sec['body']:
            if 'usage' in b:  # 0.7.60: made by usage_list(), two groups and the chains without a number
                if set(b) != {'usage', 'no'} or len(b['usage']) != 2 or not all(b['usage']):
                    sys.exit(f'{where}: section {sec["id"]}: the list of addresses has two groups with a number and the chains without one')
                continue
            kinds = set(b) - {'label', 'faq', 'ordered', 'coin'} - ({'src'} if 'p' in b else set()) - ({'fold'} if b.get('fold') is True and 'label' in b and all('chain' in x for x in b.get('list', [{}])) else set())
            if len(kinds) != 1 or not kinds <= {'p', 'list', 'note', 'links', 'cards', 'rows', 'table', 'rows_of', 'topics'} or 'coin' in b and 'list' not in b or ('label' in b and not kinds & {'p', 'links', 'list'}) or b.get('faq', True) is not True:
                sys.exit(f'{where}: section {sec["id"]}: each body block is one of p, links or list (each with an optional label), note, table, cards or rows (the list page); faq can only be true')
            if 'table' in b:
                check_table(b['table'], f'{where}: section {sec["id"]}')
            # href is one https URL, or {en, zh} when each language links to its own page
            urls = lambda h: [h.get('en'), h.get('zh')] if isinstance(h, dict) else [h]
            link_ok = lambda a: all(str(u or '').startswith('https://') for u in urls(a.get('href'))) and a.get('text', {}).get('en') and a['text'].get('zh')
            if not all(link_ok(a) for a in b.get('links', []) + [a for x in b.get('list', []) for a in x.get('src', [])]):
                sys.exit(f'{where}: section {sec["id"]}: each link needs an https:// href (or one per language) and text in en and zh')
            if any(not ((set(x) == {'en', 'zh'} and x['en'] and x['zh']) or (set(x) - {'chain'} == {'text', 'src'} and x['text'].get('en') and x['text'].get('zh') and x['src']))
                   for x in b.get('list', [])):
                sys.exit(f'{where}: section {sec["id"]}: each list item is {{en, zh}} or {{text: {{en, zh}}, src: [links]}}, with the chain it is about if it is about one')
    for a in doc.get('more') or []:  # 0.7.67: the background sources at the foot of the page, each with what it is for
        if not (str(a.get('href')).startswith('https://') and all((a.get(k) or {}).get(l) for k in ('for', 'text') for l in ('en', 'zh'))):
            sys.exit(f'{where}: more: each has an https:// href, and `for` and `text` in en and zh')
    for x in (x for s in doc.get('sections') or [] for b in s['body'] for x in [b, *(b.get('list') or [])] if isinstance(x, dict)):
        for a in x.get('src') or []:
            t = x.get('text') or x.get('p') or {}
            for l in ('en', 'zh'):
                w = a['text'][l] if a.get('on') else (a.get('after') or {}).get(l)
                if w and w not in t.get(l, ''):
                    sys.exit(f'{where}: a source stands after "{w}", which its sentence does not say: {t.get(l, "")[:80]}')
    if not doc.get('sections'):
        sys.exit(f'{where}: no sections')
    if banned_words(json.dumps(doc, ensure_ascii=False)):
        sys.exit(f'{where}: banned word: {banned_words(json.dumps(doc, ensure_ascii=False))}')
    return doc


# /notes/ (notes on big events) was withdrawn in 0.7.3: its four old addresses stay as redirect pages to the edge case they
# covered, and scripts/validate.py checks that nothing else is published under /notes/
NOTES_REDIRECTS = {'notes/': 'edge-cases/#lattice-2026-11-30', 'notes/lattice-papers-2026-11-30/': 'edge-cases/#lattice-2026-11-30'}
# 0.7.30: a category page that held one chain went; its address leads to that chain's page (both languages: tests/test_chain_slots.py)
CHAIN_REDIRECTS = {'view/view-broken/': 'raqcoin'}


GLOSSARY = 'data/glossary.json'  # one-line explanations of terms, shown where each first appears on a page


def glossary():
    g = load(GLOSSARY)
    if not g:
        return []
    for i, x in enumerate(g['terms']):
        for k in ('term', 'def', 'match'):
            if not (isinstance(x.get(k), dict) and x[k].get('en') and x[k].get('zh')):
                sys.exit(f'{GLOSSARY}: term {i + 1} needs {k} in en and zh')
        if banned_words(json.dumps(x, ensure_ascii=False)):
            sys.exit(f'{GLOSSARY}: term {i + 1} uses a banned word: {banned_words(json.dumps(x, ensure_ascii=False))}')
    return g['terms']


def table_text(t, lang):
    """A table read out row by row, for the structured data: the first cell, then the others with what their column is called."""
    s, c, e = ('：', '；', '。') if lang == 'zh' else (': ', '; ', '.')
    say = lambda x: x if isinstance(x, str) else '—' if 't' not in x else x['t'] + ''.join(f"{c}{h}{s}{w}" for h, w in x.get('two', [])) + (f"（{x['sub']}）" if x.get('sub') and lang == 'zh' else f" ({x['sub']})" if x.get('sub') else '')
    return ('' if lang == 'zh' else ' ').join(f"{say(r[0])}{s}{c.join(say(x).rstrip('。.') for x in r[1:] if say(x) != '—')}{e}" for r in t['rows'])


def page_text(x, lang):
    """One language out of an {en, zh} text, or out of every such text inside a list or dict."""
    if isinstance(x, dict) and set(x) <= {'en', 'zh'} and 'en' in x:
        return x.get(lang) or x['en']
    if isinstance(x, dict):
        return {k: page_text(v, lang) for k, v in x.items()}
    if isinstance(x, list):
        return [page_text(v, lang) for v in x]
    return x


def one_lang(x, lang):
    """Keep only the page's language in an {en, zh} text (English stays as the fallback when Chinese is missing)."""
    if isinstance(x, dict) and 'en' in x and 'zh' in x:
        y = dict(x)
        if lang == 'en':
            y.pop('zh')
        elif y.get('zh'):
            y.pop('en')
        return y
    return x


X_DAYS = 90  # the home card and the x/ page count posts on X in this many days up to the network check


ATT_DIR = ROOT / 'data' / 'attention'  # quantum attention: X post counts by day and week (scripts/attention.py)


def attention_view(views, warn_page_checks=False):
    """The attention page's numbers, all from data/attention/: the last 7 days in the data against the 7 before, the
    52-week average and every week since 2018 (attention.last7); the episodes (peaks) with the events that line up with
    them, attached by week (events.json, added only once a primary source is checked); the flagged weeks (flags.json);
    and, for comparison, how many of the largest chains let holders use post-quantum keys."""
    if not (ATT_DIR / 'x_weekly.json').exists():
        return None
    import attention as AT
    weeks = json.loads((ATT_DIR / 'x_weekly.json').read_text(encoding='utf-8'))
    daily = AT.load_daily()
    by_day = {x['date']: x['all'] for x in daily['days']}
    comp = [w for w in weeks if w['complete']]
    last52, y2023 = sum(w['all'] for w in comp[-52:]), sum(w['all'] for w in weeks if w['week'].startswith('2023'))
    fl = load('data/attention/flags.json', None) or {}
    flags = {f['week']: f['reason'] for f in fl.get('flags', [])}
    # the headline numbers come from summary.json, which attention.py writes from the same counts; a build whose counts and
    # summary disagree stops here rather than print two different numbers
    bad = AT.summary_errors(daily['days'], weeks)
    summ = load('data/attention/summary.json', None)
    if bad:
        message = 'data/attention/summary.json does not match x_daily.json (run python3 scripts/attention.py):\n' + '\n'.join(bad)
        if not warn_page_checks:
            sys.exit(message)
        print('WARNING ' + message, file=sys.stderr)
        summ = {**(summ or {}), **AT.summary_part(daily['days'], weeks)}
    evs = (load('data/attention/events.json', None) or {}).get('events', [])
    for e in evs:
        e['day_count'] = by_day.get(e.get('peak_day'))
    eps = AT.episodes(weeks, daily['days'])
    for e in eps:
        e['events'] = [x for x in evs if x['week'] in e['weeks']]
    wk = {w['week']: w for w in weeks}
    attached = {x['week'] for e in eps for x in e['events']}
    # events whose week is not a peak (the week still running, or one that no longer passes the peak rule after a revision)
    other = [dict(x, week_complete=wk[x['week']]['complete'] if x['week'] in wk else None) for x in evs if x['week'] not in attached]
    top = [v for v in views if v['rank'] is not None and v['category'] == 'needs_upgrade']
    meth = load('data/attention/method.json', None) or {}
    # 欠账总表 §6.8: the same counts per calendar month, summed from the days (a flagged week marks the month its Monday is in)
    import calendar
    mon = {}
    for x in daily['days']:
        m = mon.setdefault(x['date'][:7], [x['date'][:7], 0, 0, 0, None, 0, 0, 0])
        m[1] += x['en']; m[2] += x['zh']; m[3] += x['other']; m[7] += 1
    for w in weeks:
        if w['flag'] and w['week'][:7] in mon and not mon[w['week'][:7]][6]:
            mon[w['week'][:7]][6] = w['week']
    months = []
    for k in sorted(mon):
        m = mon[k]
        m[5] = int(m[7] == calendar.monthrange(int(k[:4]), int(k[5:]))[1])
        months.append(m[:7] + ([m[7], calendar.monthrange(int(k[:4]), int(k[5:]))[1]] if not m[5] else []))
    return {'weeks': [[w['week'], w['en'], w['zh'], w['other'], w['ratio'], int(w['complete']), w['flag'] and w['week']] for w in weeks],
            'months': months,
            # the home card's line: twelve 7-day totals, each dated by its last day, the newest being the figure beside it (0.7.14: it used to
            # end on the last complete Monday-Sunday week, a week before the figure's own window)
            'spark': [[seg[-1]['date'], sum(x['all'] for x in seg)] for seg in
                      (daily['days'][len(daily['days']) - 7 * (i + 1):len(daily['days']) - 7 * i] for i in range(11, -1, -1)) if len(seg) == 7],
            'last7': {**AT.last7(daily['days'], weeks), **summ['last7']}, 'days_in_last': sum(1 for x in daily['days'] if AT.monday(x['date']) == weeks[-1]['week']),
            'growth': round(last52 / y2023, 1) if y2023 else None, 'last52': last52, 'y2023': y2023,
            'episodes': eps, 'events_all': evs, 'pending': other, 'flags': flags,
            'flagged': [{'week': w['week'], 'all': w['all'], 'reason': flags.get(w['week'])} for w in weeks if w['flag']],
            'cleaning': {k: v for k, v in (summ.get('cleaning') or {}).items() if k in ('en', 'zh')} or None,
            'query_note': summ.get('query_note'),
            'ready': sum(1 for v in top if v['stage'] >= 4), 'top': len(top), 'start': daily['start'], 'recent_from': AT.RECENT_FROM, 'archive_to': (AT.dt.date.fromisoformat(AT.RECENT_FROM) - AT.dt.timedelta(days=1)).isoformat(), 'overlap': [AT.OVERLAP_DAYS, AT.OVERLAP_PCT], 'end': daily['end'],
            'query': (ATT_DIR / 'query.txt').read_text(encoding='utf-8').strip(), 'method': meth,
            'wiki': load('data/attention/wiki_monthly.json', None),
            'rules': {'peak_ratio': AT.PEAK_RATIO, 'peak_min': AT.PEAK_MIN}}


ATT_COL = {k: embeds.LIGHT[v] for k, v in {'en': 'att-en', 'zh': 'att-zh', 'other': 'att-o', 'surface': 'surface', 'ink': 'ink', 'ink2': 'ink-2', 'ink3': 'ink-3', 'line': 'line'}.items()}
ATT_SVG_TEXT = {
    'en': {'title': 'Quantum attention: posts on X mentioning quantum and crypto keywords, per week',
           'sub': lambda l: f"The 7 days to {l['to']}: {l['all']:,} posts, {l['vs_52w_avg_x']} times the weekly average of the 52 weeks before",
           'mark': lambda l: f"7 days to {l['to']}",
           'key': ('English', 'Chinese', 'Other languages', 'Flagged week (spam or unexplained)', 'This week, in progress (day {k} of 7)'),
           'alt': lambda l: f"Quantum attention: posts on X per week mentioning quantum and crypto keywords; the 7 days to {l['to']}: {l['all']:,} posts (Post-Quantum Blockchains by @balance0014)",
           'foot': lambda a, b: f'Source: X official post counts per day, one public query, reposts left out, {a} to {b}',
           'credit': embeds.CREDIT_EN},
    'zh': {'title': '量子关注度：X 上提到量子和加密关键词的帖子，每周',
           'sub': lambda l: f"截至 {l['to']} 的 7 天：{l['all']:,} 条，是此前 52 周周均的 {l['vs_52w_avg_x']} 倍",
           'mark': lambda l: f"截至 {l['to']} 的 7 天",
           'key': ('英文', '中文', '其他语言', '标记周（垃圾信息或原因未明）', '本周进行中（第 {k}/7 天）'),
           'alt': lambda l: f"量子关注度：X 上每周提到量子和加密关键词的帖子；截至 {l['to']} 的 7 天 {l['all']:,} 条（抗量子区块链进度表，作者 @balance0014）",
           'foot': lambda a, b: f'来源：X 官方逐日帖子计数，查询条件公开，不含转帖，{a} 至 {b}',
           'credit': embeds.CREDIT_ZH},
}


ATT_RISE, ATT_SPAN, ATT_LEAD = 0.01, 13, 13  # the saved chart starts 13 weeks before the rise: the first week from which the median of the next 13 weeks is 1% of the highest week


def rise_start(rows):
    """Where the saved chart's axis starts: a little before the rise, not at 2018 (the early years sit on the baseline beside the
    peaks, a blank half of the picture). A lone early spike does not count as the rise, so it is the first week that opens a sustained
    run (the median of ATT_SPAN weeks at ATT_RISE of the highest week), less ATT_LEAD weeks, never before row 0."""
    tot = [r[1] + r[2] + r[3] for r in rows]
    bar = ATT_RISE * max(tot)
    first = next((i for i in range(len(tot)) if statistics.median(tot[i:i + ATT_SPAN]) >= bar), 0)
    return max(0, first - ATT_LEAD)


def attention_svg(att, lang):
    """The weekly chart since 2018 as a stand-alone SVG for embedding (data/attention/chart.svg, chart-zh.svg): light
    colors written out, the title and the last 7 days on top, the credit in the corner and the source at the bottom.
    Flagged weeks are striped and the week still running has a dashed outline, as on the page."""
    T, C, l7 = ATT_SVG_TEXT[lang], ATT_COL, att['last7']
    W, H, ml, mr, mt, mb = 960, 500, 52, 16, 116, 64
    iw, ih = W - ml - mr, H - mt - mb
    rows = att['weeks'][rise_start(att['weeks']):]
    tot = [r[1] + r[2] + r[3] for r in rows]
    mx = max(tot)
    raw = mx / 4
    p = 10 ** (len(str(int(raw))) - 1)
    step = next(m * p for m in (1, 2, 5, 10) if m * p >= raw)
    top = -(-mx // step) * step
    x = lambda i: ml + i / (len(rows) - 1) * iw
    y = lambda v: mt + ih - v / top * ih
    f = lambda v: f'{v:.1f}'

    def layer(lo, hi, col):
        up = [f'{f(x(i))},{f(y(hi(r)))}' for i, r in enumerate(rows)]
        dn = [f'{f(x(i))},{f(y(lo(r)))}' for i, r in reversed(list(enumerate(rows)))]
        return f'<path d="M{"L".join(up)}L{"L".join(dn)}Z" fill="{col}"/>'

    def column(i):  # the area of one week: from the midpoint with the week before to the midpoint with the week after
        a, b = max(i - 1, 0), min(i + 1, len(rows) - 1)
        xa, xb = (x(a) + x(i)) / 2, (x(i) + x(b)) / 2
        ya, yb = (y(tot[a]) + y(tot[i])) / 2, (y(tot[i]) + y(tot[b])) / 2
        return f'{f(xa)},{f(mt + ih)} {f(xa)},{f(ya)} {f(x(i))},{f(y(tot[i]))} {f(xb)},{f(yb)} {f(xb)},{f(mt + ih)}'
    esc = lambda s: html.escape(s, quote=True)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-label="{esc(T["alt"](l7))}">',
           f'<title>{esc(T["alt"](l7))}</title>',
           f'<defs><pattern id="h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="{C["surface"]}" fill-opacity=".55"/><line x1="0" y1="0" x2="0" y2="6" stroke="{C["ink2"]}" stroke-width="1.6"/></pattern></defs>',
           f'<rect width="{W}" height="{H}" fill="{C["surface"]}"/>',
           f'<g font-family="{embeds.FONT}">',
           f'<text x="{ml}" y="34" font-size="18" font-weight="700" fill="{C["ink"]}">{esc(T["title"])}</text>',
           f'<text x="{ml}" y="58" font-size="13" fill="{C["ink2"]}">{esc(T["sub"](l7))}</text>']
    kx = ml
    for k, (col, name) in enumerate(zip((C['en'], C['zh'], C['other'], 'url(#h)', 'none'), T['key'] if not rows[-1][5] else T['key'][:-1])):
        dash = f' stroke="{C["ink2"]}" stroke-dasharray="3 2"' if k == 4 else (f' stroke="{C["ink2"]}" stroke-width=".6"' if k == 3 else '')
        name = name.format(k=att['days_in_last'])
        out.append(f'<rect x="{kx}" y="70" width="11" height="11" rx="2" fill="{col}"{dash}/><text x="{kx + 16}" y="80" font-size="11.5" fill="{C["ink2"]}">{esc(name)}</text>')
        kx += 16 + embeds.text_width(name, 11.5) + 18
    for k in range(int(top // step) + 1):
        v = k * step
        out.append(f'<line x1="{ml}" x2="{W - mr}" y1="{f(y(v))}" y2="{f(y(v))}" stroke="{C["line"]}"/><text x="{ml - 6}" y="{f(y(v) + 4)}" text-anchor="end" font-size="11" fill="{C["ink3"]}">{f"{v // 1000:,}k" if v >= 1000 else v}</text>')
    out.append(layer(lambda r: 0, lambda r: r[1], C['en']) + layer(lambda r: r[1], lambda r: r[1] + r[2], C['zh']) + layer(lambda r: r[1] + r[2], lambda r: r[1] + r[2] + r[3], C['other']))
    for i, r in enumerate(rows):
        if r[6]:
            out.append(f'<polygon points="{column(i)}" fill="url(#h)"/>')
    if not rows[-1][5]:
        out.append(f'<polygon points="{column(len(rows) - 1)}" fill="{C["surface"]}" fill-opacity=".5" stroke="{C["ink2"]}" stroke-width="1.2" stroke-dasharray="4 3"/>')
    # the last 7 days, marked at the right edge: a dot at its count and the number
    lx, ly = x(len(rows) - 1), y(l7['all'])
    out.append(f'<circle cx="{f(lx)}" cy="{f(ly)}" r="4.5" fill="{C["ink"]}" stroke="{C["surface"]}" stroke-width="1.5"/>'
               f'<text x="{f(lx - 9)}" y="{f(ly - 3)}" text-anchor="end" font-size="12" font-weight="700" fill="{C["ink"]}">{l7["all"]:,}</text>'
               f'<text x="{f(lx - 9)}" y="{f(ly + 11)}" text-anchor="end" font-size="10.5" fill="{C["ink2"]}">{esc(T["mark"](l7))}</text>')
    years = [(r[0][:4], i) for i, r in enumerate(rows) if i == 0 or rows[i - 1][0][:4] != r[0][:4]]
    if len(years) > 1 and x(years[1][1]) - x(years[0][1]) < 40:  # the first year is only a few weeks long: its label would touch the next one
        years = years[1:]
    for y4, i in years:
        out.append(f'<text x="{f(x(i))}" y="{mt + ih + 18}" text-anchor="{"start" if i == 0 else "middle"}" font-size="11" fill="{C["ink3"]}">{y4}</text>')
    out.append(f'<text x="{W - mr}" y="{mt - 14}" text-anchor="end" font-size="11" fill="{C["ink3"]}">{embeds.REPO_SHORT} · {embeds.HANDLE}</text>')
    out.append(f'<text x="{ml}" y="{H - 30}" font-size="11" fill="{C["ink3"]}">{esc(T["foot"](att["start"], att["end"]))}</text>')
    out.append(f'<text x="{ml}" y="{H - 13}" font-size="11" fill="{C["ink3"]}">{esc(T["credit"])}</text>')
    out.append('</g></svg>\n')
    return ''.join(out)


def write_attention_files(out, att):
    """The attention data next to the pages: both JSON files and the query as they are, plus CSVs with the credit on each row."""
    d = out / 'data' / 'attention'
    d.mkdir(parents=True)
    for name in ('x_weekly.json', 'x_daily.json', 'query.txt', 'events.json', 'flags.json', 'summary.json', 'wiki_monthly.json'):
        if (ATT_DIR / name).exists():
            shutil.copyfile(ATT_DIR / name, d / name)
    for lang in ('en', 'zh'):
        (d / f"chart{'-zh' if lang == 'zh' else ''}.svg").write_text(attention_svg(att, lang), encoding='utf-8')
    for name, rows, head in (('x_weekly.csv', json.loads((ATT_DIR / 'x_weekly.json').read_text(encoding='utf-8')),
                              ['week', 'all', 'en', 'zh', 'other', 'complete', 'flag', 'base8', 'ratio', 'rank']),
                             ('x_daily.csv', json.loads((ATT_DIR / 'x_daily.json').read_text(encoding='utf-8'))['days'], ['date', 'all', 'en', 'zh', 'other'])):
        buf = io.StringIO()
        w = csv.writer(buf, lineterminator='\n')
        w.writerow(head + ['credit'])
        for r in rows:
            w.writerow([('' if r[k] is None else str(r[k]).lower() if isinstance(r[k], bool) else r[k]) for k in head] + [embeds.CREDIT_EN])
        (d / name).write_text(buf.getvalue(), encoding='utf-8')


def x_stats(views, checked):
    """Posts on X in the X_DAYS before the check: the numbers on the home card and the x/ page, and the posts themselves."""
    day = date.fromisoformat(checked)
    since, since30 = (day - timedelta(days=X_DAYS)).isoformat(), (day - timedelta(days=30)).isoformat()
    posts = sorted(({**t, 'chain': v['id']} for v in views for t in v['x_talk'] if since <= t['date'] <= checked),
                   key=lambda t: (t['date'], t['chain']), reverse=True)
    talk = [v for v in views if any(t['chain'] == v['id'] for t in posts)]
    top = [v for v in views if v['rank'] is not None and v['category'] == 'needs_upgrade']  # the same group as headline()
    top_talk = [v for v in talk if v in top]
    stats = {'days': X_DAYS, 'chains': len(talk), 'posts': len(posts), 'accounts': len({t['who'] for t in posts}),
             'posts30': sum(1 for t in posts if t['date'] >= since30), 'usable': sum(1 for v in talk if v['stage'] >= 4),
             'rest_by_stage': [sum(1 for v in talk if v['stage'] == s) for s in range(4)],
             'top': len(top), 'top_talk': len(top_talk), 'top_usable': sum(1 for v in top_talk if v['stage'] >= 4),
             'usable_native': sum(1 for v in talk if v['stage'] >= 4 and v['category'] == 'native')}
    return stats, posts


def x_history(views):
    """Every post on X in the data, newest first: the list on the x/ page (its numbers stay on the last X_DAYS). Inside a day the projects'
    own accounts come first, then the bigger chains; the stream on /changes/ has the same order. `bare` is the sentence of a card: a card names the
    chain and, for anyone but the project's own account, the author and the role."""
    rank = {v['id']: v['rank'] or 999 for v in views}
    rows = sorted(({**t, 'chain': v['id'], 'bare': AGAIN.bare(t, (v['name'], v['zh_name'] or ''), t['role'] != 'official')} for v in views for t in v['x_talk']), key=lambda t: (t['role'] != 'official', rank[t['chain']], t['chain'], t['url']))
    return sorted(rows, key=lambda t: t['date'], reverse=True)


# Updates (/changes/, 0.7.31 P216): one stream of what happened (the chains' dated timeline rows) and what the projects say on X, for
# the last STREAM_DAYS days and the rest of the month they begin in, newest first. The home page's news card is its newest rows, NEWS_N
# of them, one per chain.
STREAM_DAYS = 90
# 0.7.41: a month's page holds its whole month and stays for good. The page of September 2026 was cut at the 90 days and showed 2 of its
# 36 entries; one more week and its address would have been gone.
MONTHS_FROM = '2026-09'
NEWS_N = 3
# within one day: a step on mainnet before a testnet, code, a proposal, someone else's work, then plans and statements
STREAM_TYPES = ('mainnet', 'testnet', 'wallet', 'code', 'proposal', 'thirdparty', 'research')


def checked_step(v):
    """"Latest step on this chain", shown beside a post on X: the chain's newest step on record, something that exists (code, a proposal, a testnet,
    mainnet), not a plan or a statement; where the chain has only those, the newest of them. None when nothing is on record."""
    rows = [t for t in v['timeline'] if DATED.match(t.get('date') or '') and not t.get('checked') and ANS.own_step(t)]
    t = max([t for t in rows if t['type'] != 'research'] or rows, key=lambda t: day_of(t['date']), default=None)
    return {'d': t['date'], 't': t.get('news') or {'en': t['en'], 'zh': t.get('zh') or t['en']}} if t else None


def stream_upto(views, checked, released):
    """The last day Updates shows: the site's data date, the release day or the newest dated stage change, whichever is later."""
    return max([released, data_as_of(views, checked)] + [h['date'] for v in views for h in v['history'] if h.get('date')])


def stream_since(upto):
    """The first day of the stream: the first of the month its STREAM_DAYS days begin in, so no month in it is cut."""
    return (date.fromisoformat(upto) - timedelta(days=STREAM_DAYS)).isoformat()[:7] + '-01'


def stream(views, upto, lang, since=None):
    """The rows of the stream for one language, from `since` (stream_since) on; an entry known only by its month stands after the days of that month: {k: its address on the page, id or ids: the chain(s), d: day, t: text, url} and, for a
    post, {x: 1, role, who, rel}. Inside a day the two kinds take turns, so neither hides the other; each kind keeps a fixed order."""
    say = lambda x: x.get(lang) or x['en']
    rank = {v['id']: v['rank'] or 999 for v in views}
    kinds = {t: i for i, t in enumerate(STREAM_TYPES)}
    since = since or stream_since(upto)
    prog, posts = {}, {}
    for e in sorted(recent_events(views, upto, since=since), key=lambda e: (kinds.get(e['type'], 99), rank[e['id']], e['id'], e['url'] or '')):
        prog.setdefault(e['date'], []).append({**({'ids': e['ids']} if e.get('ids') else {'id': e['id']}), 'd': e['date'], 't': say(e.get('news') or e), 'url': e['url']})
    for t in x_history(views):
        if since <= t['date'] <= upto:
            posts.setdefault(t['date'], []).append({'id': t['chain'], 'd': t['date'], 't': say(t['bare']), 'url': t['url'], 'x': 1, 'role': t['role'],
                                                    'who': t['who'], 'rel': say(t['relation'])})
    out, seen = [], {}
    for d in sorted({*prog, *posts}, reverse=True):
        for pair in itertools.zip_longest(prog.get(d, []), posts.get(d, [])):
            for e in filter(None, pair):
                k = f"{e.get('id') or 'chains'}-{d}{'-x' if e.get('x') else ''}"
                seen[k] = seen.get(k, 0) + 1
                out.append({'k': k if seen[k] == 1 else f'{k}-{seen[k]}', **e})
    return out


# /changes/ itself carries only the newest whole days of the stream (at least STREAM_INLINE entries, enough for the first screens of
# both views); every entry is also on a page of its month (changes/<yyyy-mm>/), which "Show all" and an older entry's anchor read
STREAM_INLINE = 60
FEED_N = 50  # rows of the feed


def usage_of(c):
    """How many addresses hold or have switched to post-quantum signatures: data/usage.json, for the chains where holders can use them. No total: the fixed words that say why."""
    doc = load('data/usage.json')
    if c['stage'] < 4:
        return None
    x = doc['chains'].get(c['id'])
    if not x or x['count'] is None:  # 0 is a result where every transaction was read (Verona)
        return {'no': doc['none'][next((k for k in ('private', 'counting') if c['id'] in doc[k]), 'none')]}
    h = x['history']
    return {'n': x['count'], 'd': x['as_of'], 'src': x['source'] if x.get('source_shows_count', True) else '', 'what': x['what'], 'how': x['how'], 'check': doc['checks'][x['check']], 'note': doc['note'], 'kind': x['kind'], 'every': 'week' if c['id'] in WEEKLY else 'day',
            **{k: x[k] for k in ('pct', 'amount', 'active', 'txs', 'newest', 'tip', 'method_from') if x.get(k)}, **({'hist': h} if len(h) >= 14 else {})}


def usage_list(vs, nm):
    """The same numbers for the list page: two groups that count different things, each by its number; then the chains without one, by the reason."""
    say = lambda v: {'id': v['id'], 'icon': v['icon'], 'name': nm(v), 'ticker': v['ticker'], **{k: x for k, x in v['use'].items() if k in ('n', 'd', 'pct', 'amount', 'txs', 'newest', 'kind', 'tip', 'every')}}
    no = {}
    for v in vs:
        if v['use'].get('no'):
            no.setdefault(v['use']['no']['en'], []).append(v)
    return {'usage': [[say(v) for v in sorted((v for v in vs if v['use'].get('kind') == k), key=lambda v: -v['use']['n'])] for k in ('native', 'optin')],
            'no': [{'t': g[0]['use']['no'], 'of': [{'id': v['id'], 'icon': v['icon'], 'name': nm(v), 'ticker': v['ticker']} for v in g]} for g in no.values()]}


def news_index(views, upto):
    """assets/news.json: what the search over the updates reads (scripts/site/news.js): every entry of the month pages with its words in both languages, and each chain's week of posts for
    the search on /attention/. n: [{i: chain id or ids, d, en, zh, u: source, k: its address on its month's page, x: a post, w: who wrote it, s: numbers of proposals named only in
    the full record of the event (BIP-360)}]."""
    ref = {(v['id'], t.get('url')): sorted(set(re.findall(r'\b[A-Z]{2,6}-\d+\b', t['en']))) for v in views for t in v['timeline']}
    a, b = (stream(views, upto, lg, since=MONTHS_FROM + '-01') for lg in ('en', 'zh'))  # what the month pages hold: every result has its place on the site
    n = []
    for e, z in zip(a, b):
        s = [x for x in ref.get((e.get('id'), e['url']), []) if x not in e['t']]
        n.append({'i': e.get('ids') or e['id'], 'd': e['d'], 'en': e['t'], 'zh': z['t'], 'u': e['url'], 'k': e['k'],
                  **({'x': 1, 'w': e['who'], 'r': e['role'], **({'l': {'en': e['rel'], 'zh': z['rel']}} if e.get('rel') and e['role'] != 'official' else {})} if e.get('x') else {}), **({'s': ' '.join(s)} if s else {})})
    en, zh = (stream_chains(views, a, lg) for lg in ('en', 'zh'))  # what a card says of its chain, as in the stream
    steps = {k: {**{f: x for f, x in s.items() if f != 't'}, **({'en': s['t'], 'zh': zh[k]['t']} if 't' in s else {})} for k, s in en.items()}
    return {'n': n, 's': steps, 'x': {v['id']: v['xc'] for v in views if (v.get('xc') or {}).get('q')}}


def stream_inline(rows):
    out, progress = [], 0
    for _, day in itertools.groupby(rows, key=lambda e: e['d']):
        if len(out) >= STREAM_INLINE and progress >= 12:
            break
        day = list(day)
        out += day
        progress += sum(1 for e in day if not e.get('x'))
    return out


def stream_months(rows):
    """[[yyyy-mm, entries]], newest first."""
    return [[m, len(list(g))] for m, g in itertools.groupby(rows, key=lambda e: e['d'][:7])]


def stream_chains(views, rows, lang):
    """What a card of the stream says of its chain: its stage now and, for a chain with a post, the newest step on record."""
    posts = {e['id'] for e in rows if e.get('x')}
    ids = {i for e in rows for i in e.get('ids') or [e['id']]}
    out = {}
    for v in views:
        if v['id'] in ids:
            s = checked_step(v) if v['id'] in posts else None
            out[v['id']] = {'s': v['stage'], **({'c': v['cchk']} if v.get('cchk') else {}), **({'d': s['d'], 't': s['t'].get(lang) or s['t']['en']} if s else {})}
    return out


def one_per_chain(rows, n):
    """The newest rows, one per chain (0.7.9: two same-day rows of one chain filled the home page's box)."""
    out, seen = [], set()
    for e in rows:
        if e.get('id') and e['id'] not in seen:
            seen.add(e['id'])
            out.append(e)
    return out[:n]


# what the watchlist block and the search read of a chain pending listing; the rest of a chain's row is not sent (the home page has a size limit per chain)
WATCH_KEYS = ('id', 'name', 'zh_name', 'ticker', 'aliases', 'pinyin', 'icon', 'category', 'rank', 'stage', 'listing',
              'algo', 'sfam', 'ssf', 'sgn', 'sgm', 'pr', 'mig', 'audit')  # the fields the filters and the search read


def home_view(v, lang):
    """The home page only needs what its table, blocks and charts show; everything else is on the chain's own page.
    Long texts carry only the page's language, to keep the page small."""
    n, b, code = v['net'], v['net']['block'], v['net']['code']
    keep = ('id', 'icon', 'name', 'zh_name', 'aliases', 'pinyin', 'ticker', 'kind', 'category', 'ht', 'rank', 'stage', 'algo', 'chips', 'fam', 'sfam', 'ssf', 'status', 'schemes', 'sgn',
            'cov', 'prog', 'scope', 'design', 'netw', 'claim', 'basis_grade', 'flags', 'econ')
    h = {k: v[k] for k in keep}
    if v.get('sgm'):  # two post-quantum signatures: the same kind of mathematics or not (the filter's explanation names the chains)
        h['sgm'] = v['sgm']
    if v.get('pr'):  # how binding a pair of signatures is
        h['pr'] = v['pr']
    if v['agility'] != 'unknown':  # the home page carries only a stated value (the client reads a missing one as 'unknown'): size limit
        h['agility'] = v['agility']
    # token economics: the table, filters and tooltips read only the values; each value's source, the note and the check date
    # are shown on the chain's own page (0.7.6, 专页 12-10: the home page was 445 KB)
    if h['econ']:
        h['econ'] = {k: {f: x for f, x in h['econ'][k].items() if f != 'src'} for k in ('cons', 'issue', 'burn', 'cap') if k in h['econ']}
    # a chain's own scheme names and deployed-status line, only where it has them (the table shows the same text as the chain page)
    if v['slab']:
        h['slab'] = v['slab']
    if v['snote']:
        h['snote'] = v['snote']
    if v['srole']:  # 0.7.30: without it the table named a scheme that is only proposed as if it were in use (Aptos, QRL, Tidecoin)
        h['srole'] = v['srole']
    if v['sfro']:  # the family table's lists: a family the chain has only proposed or tries on a testnet
        h['sfro'] = v['sfro']
    h['tags'] = {'t': [[t['n'] and t['n'][lang], t['r']] for t in v['tags']['t']], 'm': v['tags']['m']}
    if v['cchk']:
        h['cchk'] = v['cchk']
    if v['pqc'] and v['stage'] < 3 and not v['audit']:  # 0.7.40: the audit line of a comparison says what the chain's own page says (Bitcoin: only unmerged code)
        h['pqc'] = v['pqc']
    if v['alab']:  # 0.7.30: without it the comparison pages listed every scheme of a stage 3 chain as "On testnet" (TRON, Ethereum)
        h['alab'] = one_lang(v['alab'], lang)
    if LST.is_watch_view(v):  # the watchlist block and the search read this; a listed chain carries nothing
        h['listing'] = {**LST.gates(v['listing'], v['netw'] == 'mainnet', v['net']['status'] == 'stalled'), 'on': v['listing'].get('eligible_on')}
    h['reviewed'] = v['reviewed']
    if v['category'] == 'native':  # the day its present network started; '' while it is not live
        h['up'] = (v.get('since') or {}).get('date') or ''
    h['mig'] = {'value': v['mig']['value']} if v['mig'] else None
    h['audit'] = v['audit']['value'] if v['audit'] else None
    h['next'] = one_lang((v['four'] or {}).get('next'), lang) if v['stage'] == 3 else None
    # the home table shows the newest row's day, text, grade and "not counted" flag; its link and type are on the chain's own page, and the
    # "moved" list reads only the day of the newest counted row (0.7.9: these two rows were 39 KB of the home page)
    if h['prog'].get('latest'):
        h['prog'] = dict(h['prog'], latest={'date': h['prog']['latest']['date']})
    if h['prog'].get('last'):
        # 0.7.29: the home column reads the plain news sentence of the row (its technical name is on the chain page and /changes/), which keeps the rows inside the page budget
        lt = {k: x for k, x in h['prog']['last'].items() if k not in ('url', 'type')}
        if lt.get('news'):
            lt['en'], lt['zh'] = lt['news']['en'][:1].upper() + lt['news']['en'][1:] if re.match(r'[a-z]+ ', lt['news']['en']) else lt['news']['en'], lt['news']['zh']
        lt.pop('news', None)
        h['prog'] = dict(h['prog'], last=one_lang(lt, lang))
    h['since'] = {k: v['since'][k] for k in ('date', 'basis', 'grade')} if v['since'] else None
    h['net'] = {'status': n['status'], 'q': n.get('q'), 'run': n.get('run'), 'block': {'ok': bool(b.get('ok')), 't': b.get('t'), 'url': bool(b.get('url'))},
                'code': {'repo': bool(code.get('repo')), 'c90': code.get('c90')} if code else None}
    return h


# The monthly milestone chart covers this many months, ending with the month of the latest check.
CHART_MONTHS = 24
CHART_TYPES = ('proposal', 'testnet', 'mainnet')


def milestone_months(views, checked):
    """Dated proposal, testnet and mainnet milestones per month across all chains, for the home page chart.
    Entries marked as our own checks (checked: true) are not project events, so they are left out, as are entries dated
    only to a quarter or undated."""
    y, m = int(checked[:4]), int(checked[5:7])
    months = []
    for _ in range(CHART_MONTHS):
        months.append(f'{y:04d}-{m:02d}')
        y, m = (y, m - 1) if m > 1 else (y - 1, 12)
    months.reverse()
    counts = {k: [0] * len(CHART_TYPES) for k in months}
    for v in views:
        for t in v['timeline']:
            d = t.get('date') or ''
            if t['type'] in CHART_TYPES and re.match(r'^\d{4}-\d{2}(-\d{2})?$', d) and not t['checked'] and not t['np'] and d[:7] in counts:
                counts[d[:7]][CHART_TYPES.index(t['type'])] += 1
    return {'types': list(CHART_TYPES), 'months': [[k] + counts[k] for k in months]}


def milestone_events(views):
    """Every dated proposal, testnet and mainnet milestone that is a project event, as [date, type index, chain id], for
    the home chart that bins them by year, month or week in the browser."""
    ev = []
    for v in views:
        for t in v['timeline']:
            d = t.get('date') or ''
            if t['type'] in CHART_TYPES and MONTH.match(d) and not t['checked'] and not t['np']:
                ev.append([d, CHART_TYPES.index(t['type']), v['id']])
    return sorted(ev)


CSV_COLUMNS = ('id', 'name', 'ticker', 'group', 'kind', 'market_cap_rank', 'stage', 'stage_name', 'algorithm',
               'default_signature', 'standard_status', 'security_level', 'publicly_broken_parameters', 'coverage', 'migration', 'migration_source', 'audit', 'audit_source',
               'pq_progress_90d', 'latest_pq_progress', 'network_status', 'pq_mainnet_since', 'pq_mainnet_since_basis',
               'pq_mainnet_since_source', 'stage_basis', 'stage_source', 'last_reviewed', 'page', 'category', 'credit',
               'data_version', 'data_checked', 'listing', 'signature_sets',
               'x_posts_7d', 'x_posts_prev_7d', 'x_quantum_7d', 'x_quantum_prev_7d', 'x_window_end',
               'latest_milestone', 'signatures_per_payment')  # columns are only added at the end, never moved; listing: listed or watch

CSV_STATUS = {'std': 'nist_standard', 'sel': 'nist_selected', 'hash': 'stateful_hash_based', 'round3': 'nist_round3_candidate',
              'dropped': 'nist_not_selected', 'var': 'variant_not_reviewed', 'custom': 'own_construction', 'none': 'none'}


def listing_view(c):
    """The chain's listing as the site uses it: scripts/listing.py's decision, with the notes of a listed chain as {en, zh} texts."""
    L = LST.effective(c.get('listing'))
    if L.get('notes') is not None:
        L = {**L, 'notes': [{'k': k, **LST.NOTES[k]} for k in L['notes']]}
    return L if (c.get('listing') or L.get('notes')) else None


def xc_csv(v):
    """x_posts_7d, x_posts_prev_7d, x_quantum_7d, x_quantum_prev_7d, x_window_end: empty where a window is not complete."""
    x = v.get('xc') or {}
    q = x.get('q') or {}
    f = lambda n: '' if n is None else n
    full = lambda r: r.get('days') == 7  # the _7d columns are full weeks only
    return [f(x.get('n') if full(x) else None), f(x.get('prev')), f(q.get('n') if q and full(q) else None), f(q.get('prev')), x.get('end', '')]


def sig_sets_csv(v):
    """signature_sets column: `scheme params | standard or non-standard parameters | NIST track | role | published break date, `unchecked`, `weakened` (an attack is published, not a practical break) or none_found`, rows joined by ' ; '."""
    return ' ; '.join(f"{r['params']} | {'standard' if r['param_std'] else 'non_standard'}_parameters | {CSV_STATUS.get(r['track']) or {'pre2': 'pre_standard_round2', 'pre3': 'pre_standard_round3'}[r['track']]} | {r['role']} | "
                      f"{(r.get('break') or {}).get('date') or (r.get('attack') or {}).get('state', 'none_found')}" for r in v.get('sig_sets') or [])


def status_csv(v):
    return '; '.join(f"{SCHEME_NAMES[k] or 'own'}={CSV_STATUS[st]}" if SCHEME_NAMES.get(k) or st == 'custom' else CSV_STATUS[st]
                     for k, st in v['schemes'])


def level_csv(ap):
    lv = ap['level']
    if lv is None or isinstance(lv, str):
        return lv or ''
    return ' / '.join(str(x) for x in lv) + ''.join(f'; {f} set not stated' for f in ap.get('open') or [])


def list_counts(views):
    """How many chains are at each stage, and which offer post-quantum signatures on mainnet (stage 4 or 5)."""
    n = {st: sum(1 for v in views if v['stage'] == st) for st in range(6)}
    return n, n[4] + n[5]


def home_seo_fields(views):
    """Counts the home title and description use: listed chains, those a holder can use on mainnet, default and opt-in.
    Same figures as the homepage answer (headline / list_counts), never written as literals."""
    n, live = list_counts(views)
    return {'live': live, 'total': len(views), 'default': n[5], 'optin': n[4]}


def llms_answers(views, head, asof, base, lang):
    """The short questions and answers llms.txt opens with, each with its page and the date it was checked: the home page's
    answer, the question a searcher types for the two largest chains (the same words as their pages' FAQ), the list of what can
    be used today and what only has a proposal, the two chains side by side, and what the stages mean. Every number is counted
    from the data, the same counts as the pages."""
    zh, o = lang == 'zh', ORIGIN + base + ('zh/' if lang == 'zh' else '')
    n, use = list_counts(views)
    hq, ha = home_answer(views, head, asof, lang)
    two = sorted((v for v in views if v['rank'] is not None and v['category'] == 'needs_upgrade'), key=lambda v: v['rank'])[:2]
    name = lambda v: v['zh_name'] if zh and v['zh_name'] else v['name']
    # 0.7.14 (A11): one literal command first, so a script or an AI has Bitcoin's stage before it reads anything else
    cmd = f'curl -s {o}data/chains/bitcoin.json | jq \'{{name, stage, stage_name: .stage_name.en, coverage, last_reviewed}}\''
    lines = ['## 快速开始' if zh else '## Quick start', '',
             ('取比特币的阶段（无需密钥）：' if zh else "Bitcoin's stage from code (no key):"), '', '```', cmd, '```', '',
             (f'每条链同理，换成 data/chains/{{id}}.json；全部链见 {o}data/chains/index.json。署名：见文末「如何引用」。' if zh else
              f'Any chain the same way: data/chains/{{id}}.json. Every chain: {o}data/chains/index.json. Credit: see "How to cite" at the end.'), '',
             '## 简答' if zh else '## Short answers', '',
             (f'数据最近核对 {asof}。每个回答都在所链接的页面上，附出处。' if zh else f'Data checked {asof}. Each answer is on the linked page, with its source.'), '']
    lines.append(f'- {hq}{"" if zh else " "}{flat(ha, lang)} [{"全部链" if zh else "All chains"}]({o}) · [{"进度清单" if zh else "Status list"}]({o}view/)')
    for v in two:
        a = page_answer(v, lang)
        lines.append(f'- {a["q"]}{"：" if zh else ": "}{stage_line(v, lang)}{"" if zh else " "}{v["sigl"][lang]} ' + (f'[{name(v)}]({o}chains/{v["id"]}/)，最近核对 {v["reviewed"]}' if zh else f'[{name(v)}]({o}chains/{v["id"]}/), checked {v["reviewed"]}'))
    if zh:
        lines.append(f'- 哪些区块链今天就能用抗量子签名？{len(views)} 条链里，{use} 条的主网支持（{n[5]} 条默认使用，{n[4]} 条需要自己选用）；'
                     f'{n[3]} 条只在测试网上，{n[2]} 条只有提案，{n[1]} 条只有研究，{n[0]} 条暂无公开进展。按持币人今天能不能用抗量子签名分组，不是排行。[抗量子币和区块链名单]({o}quantum-resistant-blockchains/)')
    else:
        lines.append(f'- Which blockchains offer post-quantum signatures? Of {len(views)} chains, {use} offer them on mainnet '
                     f'({n[5]} by default, {n[4]} as an opt-in); {n[3]} are on a public test network only, {n[2]} have a proposal, {n[1]} are at research and {n[0]} have nothing public. '
                     f'Grouped by whether holders can use post-quantum signatures today, not a ranking. [The list]({o}quantum-resistant-blockchains/)')
    a, b = two
    lines.append('- ' + (f'{name(a)}和{name(b)}对比？{name(a)}处于阶段 {a["stage"]}（{STAGE_NAMES["zh"][a["stage"]]}），{name(b)}处于阶段 {b["stage"]}（{STAGE_NAMES["zh"][b["stage"]]}）。[{name(a)} 对比 {name(b)}]({o}compare/{a["id"]}-vs-{b["id"]}/)'
                 if zh else f'How do {name(a)} and {name(b)} compare? {name(a)} is at stage {a["stage"]} ({STAGE_NAMES["en"][a["stage"]]}) and {name(b)} at stage {b["stage"]} ({STAGE_NAMES["en"][b["stage"]]}). '
                            f'[{name(a)} vs {name(b)}]({o}compare/{a["id"]}-vs-{b["id"]}/)'))
    lines.append('- ' + ('阶段怎么定？' + stage_list('zh') + '；只看已经上线的内容。'
                         f'[方法说明]({o}method/)' if zh else
                         'What do the stages mean? ' + stage_list('en') + '; only what is already live counts. '
                         f'[Method]({o}method/)'))
    return lines + ['']


def write_llms_zh(out, views, checked, release, base, asof, extra=(), watch=()):
    """zh/llms.txt: the Chinese counterpart of llms.txt (same facts, same data files, the Chinese pages), with the short answers
    first, the data licence and the citation lines."""
    o, oz = ORIGIN + base, ORIGIN + base + 'zh/'
    head = headline(views, checked)
    t = TEXT['zh']
    lines = [f'# {t["brand"]}', '',
             f'> 开放、逐条核对出处的区块链抗量子签名进度表。{len(views)} 条链，每条按 0 到 5 分阶段评定，依据原始出处（{stage_list("zh")}）。'
             f'数据截至 {asof}，版本 {release["version"]}。只评已经上线的内容，不预测现有密码学何时被破解，也不涉及价格。英文版：{o}llms.txt', '',
             *llms_answers(views, head, asof, base, 'zh'),
             f'需要升级、在自己网络上运行的链，CoinGecko 市值前 {TOP_N} 名的都收录。{LST.RULE["zh"]}收录规则：{oz}listing/', '',
             '## 页面',
             f'- [全部链]({oz})：表格、阶段图表和时间线', f'- [进度清单]({oz}view/)：哪些链今天能用抗量子签名、哪些还只有提案，按持币人能做什么分组（不是排行）',
             f'- [对比]({oz}compare/)：市值最大的几条链并排，每两条链一页', f'- [方法说明]({oz}method/)：阶段怎么定、证据等级、网络检查、覆盖范围和局限',
             f'- [动态]({oz}changes/)：{stream_since(checked)} 以来项目做了什么、在 X 上说了什么，新的在前，每条发言旁附这条链最近一步和现在的阶段；另有阶段变化',
             f'- [免责声明]({oz}disclaimer/)：不是投资建议，不是对链的整体评级，也不做预测',
             *[f'- [{d["nav"]["zh"]}]({oz}{d["slug"]}/)：{d["desc"]["zh"]}' for d in extra], '',
             '## 数据（CC BY 4.0：注明出处即可使用、转载和改编，商用也可以，无需申请；见 LICENSE）',
             '引用、嵌入、用数据都欢迎，写明出处；不许拿程序去做同类网站。程序从 0.7.54 版起用 PolyForm Shield 1.0.0，之前是 MIT。', '',
             f'- [llms-full.txt]({o}llms-full.txt)：每条链一段（英文）：阶段、阶段依据的原句和出处、核对日期和页面',
             f'- [chains.csv]({o}data/chains.csv)：每条链一行：阶段、算法、标准状态、覆盖范围、迁移方式、审计、网络状态、出处和应显示的署名',
             f'- [chains.json]({o}data/chains.json)：每条链的阶段、证据、里程碑和出处', f'- [network.json]({o}data/network.json)：最近一次每日网络检查',
             f'- 接口：[data/chains/index.json]({o}data/chains/index.json) 列出所有链，data/chains/{{id}}.json 是单条链；[OpenAPI 3.1 描述]({o}data/openapi.json)',
             f'- 代码仓库：{REPO}', '',
             '## 如何引用',
             f'{t["brand"]}（版本 {release["version"]}，数据最近核对 {asof}）。{oz} 。请引用链页面和你读到它的日期；出处变了，阶段就会变。', '',
             '转载或使用数据时，请写这一行署名：', '', embeds.CREDIT_ZH, '',
             f'代码仓库：{embeds.REPO_URL} · X：{embeds.AUTHOR_URL}（@balance0014）']
    lines += watch_lines(watch, 'zh', o)  # before the list of chains, which stays the last section
    lines += ['', '## 收录的链']
    for v in sorted(views, key=lambda v: (-v['stage'], v['rank'] or 999, v['name'])):
        since = f"；主网使用抗量子签名始于 {v['since']['date']}" if v['since'] else ''
        lines.append(f"- [{name_tk(v, 1)}]({oz}chains/{v['id']}/)：阶段 {v['stage']}，{STAGE_NAMES['zh'][v['stage']]}{since}；最近核对 {chain_date(v)}")
    (out / 'zh').mkdir(exist_ok=True)
    (out / 'zh' / 'llms.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8')


def write_data_files(out, views, checked, release, base, has_changes, tpages=(), att=None, asof=None, watch=()):
    """Data downloads and llms.txt, served next to the pages so people and AI assistants can read the tracker without
    the website. They are written fresh from data/ on every build, so they always match the pages. llms.txt is dated by
    asof, the data date the home page shows (the network check date when not given)."""
    asof = asof or checked
    d = out / 'data'
    d.mkdir()
    for name in ('network.json', 'projects.json', 'sources.json', 'release.json', 'usage.json'):  # 12-22: release.json too, so scripts read the live version, not main
        shutil.copyfile(ROOT / 'data' / name, d / name)
    if (ROOT / 'data' / 'source-archive.json').exists():  # §6.6: the web-archive copies of the sources, published as found
        shutil.copyfile(ROOT / 'data' / 'source-archive.json', d / 'source-archive.json')
    # chains.json as we maintain it, stamped with the data version and check date like the API files
    full = load('data/chains.json')
    # data_checked is the site's one "data checked" date (data_as_of), the date the pages and citations show (0.7.4, B15)
    full = {k: full[k] for k in ('schema_version',)} | {'version': release['version'], 'data_checked': asof} | \
        {k: v for k, v in full.items() if k != 'schema_version'}
    # 0.7.31: every entry says "listed" or "watch" as the listing rule reads it (our own file keeps the older word on a chain whose missing points no longer hold it back)
    full['chains'] = [{**c, 'listing': {**(c.get('listing') or {}), **LST.effective(c.get('listing'))}} for c in full['chains']]
    (d / 'chains.json').write_text(json.dumps(full, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    page = lambda v: ORIGIN + base + f"chains/{v['id']}/"
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator='\n')
    w.writerow(CSV_COLUMNS)
    # the download keeps every chain, with its listing status in the last column; the counts and texts below take the listed ones only
    for v in sorted(views, key=lambda v: (v['rank'] or 999, -v['stage'], v['name'])) + list(watch):
        s = v['since'] or {}
        mig, aud, prog = v['mig'] or {}, v['audit'] or {}, v['prog']
        w.writerow([v['id'], v['name'], v['ticker'], v['group'], v['kind'], v['rank'] or '', v['stage'], STAGE_NAMES['en'][v['stage']],
                    v['algo']['en'], 'classical' if v['stage'] < 5 else 'proof' if SIG.proof_only(v) else 'post-quantum', status_csv(v), level_csv(v['ap']) if v['stage'] >= 3 else 'not_applicable',
                    'yes' if v['oldk'] else '', v['cov'], mig.get('value', ''), mig.get('source_url', ''),
                    aud.get('value', ''), aud.get('source_url', ''), prog['n90'], (prog['latest'] or {}).get('date', ''),
                    v['net']['status'], s.get('date', ''), s.get('basis', ''), s.get('source_url', ''),
                    v['basis']['en'], v['basis_src'] or '', v['reviewed'], page(v), v['category'], embeds.CREDIT_EN,  # the credit travels with every row
                    release['version'], asof, LST.of_view(v)['status'], sig_sets_csv(v),
                    *xc_csv(v), (prog['last'] or {}).get('date', ''), SB.csv_of(v['sgg'])])
    (d / 'chains.csv').write_text(buf.getvalue(), encoding='utf-8')
    top = [v for v in views if v['rank'] is not None and v['category'] == 'needs_upgrade']
    by_stage = lambda vs: ', '.join(f'stage {s}: {sum(1 for v in vs if v["stage"] == s)}' for s in range(6))
    lines = [f'# {TEXT["en"]["brand"]}', '',
             f'> An open, source-checked tracker of post-quantum signatures on blockchains. {len(views)} chains, each rated on '
             f'a 0 to 5 scale from primary sources ({stage_list("en")}). Data as of {asof}; version {release["version"]}. It rates only what is '
             f'already live, does not predict when current cryptography might be broken and says nothing about prices. '
             f'Chinese version of this file: {ORIGIN + base}zh/llms.txt', '',
             *llms_answers(views, headline(views, checked), asof, base, 'en'),
             'Three categories, from two facts (is there a mainnet; did it start with post-quantum signatures by default): '
             f'chains that need upgrading ({sum(1 for v in views if v["category"] == "needs_upgrade")}: mainnet launched with classical signatures, stage 0 to 4, or 5 once post-quantum becomes the default), '
             f'post-quantum native chains ({sum(1 for v in views if v["category"] == "native")}: post-quantum by default since the current mainnet\'s genesis, always stage 5) and '
             f'pre-mainnet projects ({sum(1 for v in views if v["category"] == "pre_mainnet")}: testnet or devnet only, designed for post-quantum signatures from the start, stage 0 to 3; pending listing until the mainnet has run for {rules.words("mainnet_days")} days in a row). '
             f'Chains that need upgrading are listed when they run their own network among the CoinGecko top {TOP_N} by market cap. {LST.RULE["en"]} '
             f'Outside the top {TOP_N}, a project is listed only when it meets the listing bar ({ORIGIN + base}listing/); until then it is pending listing, shown on its own page and in the watchlist and not counted anywhere above.', '',
             f'Chains that need upgrading among the CoinGecko top {TOP_N} by market cap ({len(top)} chains with their own network): {by_stage(top)}.', '',
             '## Pages',
             f'- [All chains]({ORIGIN + base}): table, stage charts and timeline; Chinese version at {ORIGIN + base}zh/',
             f'- [Status list]({ORIGIN + base}view/): which chains offer post-quantum signatures on mainnet and which only have a proposal, grouped by what a holder can do (not a ranking)',
             f'- [Compare]({ORIGIN + base}compare/): the largest chains side by side, with a page for each pair',
             f'- [Method]({ORIGIN + base}method/): how stages are rated, evidence grades, network checks, coverage and limits']
    lines.append(f'- [On X]({ORIGIN + base}x/): every post on X we have recorded, newest first (headline numbers cover the last {X_DAYS} days), by official accounts '
                 f'and people with a public identity around each chain, about its post-quantum plans; each original post checked; claims only, they never change a stage')
    lines.append(f'- [Updates]({ORIGIN + base}changes/): what projects did and what they said on X since {stream_since(checked)}, newest first, each post beside the latest step on that chain and its stage now; then stage changes; '
                 f'also as RSS ({ORIGIN + base}changes/feed.xml)')
    if att:
        l7 = att['last7']
        lines.append(f'- [Quantum attention]({ORIGIN + base}attention/): posts on X per week mentioning quantum and crypto keywords and about post-quantum '
                     f"cryptography, every day since 2018 (X official counts; query in data/attention/query.txt), with the peaks. The 7 days to "
                     f"{l7['to']}, the last day in the data: {l7['all']:,} posts, {l7['vs_52w_avg_x']} times the weekly average of the 52 weeks before; the latest complete week "
                     f"(from {l7['rank_week']}) ranks #{l7['rank_among_weeks']} of {l7['weeks_ranked']} complete weeks. Data: "
                     f'{ORIGIN + base}data/attention/x_weekly.csv, x_daily.csv, x_weekly.json, x_daily.json, flags.json (weeks left out of '
                     f'the baseline and rank), events.json, summary.json (the headline figures, cleaning and query notes); chart to embed: chart.svg (chart-zh.svg)')
    lines.append(f'- [About]({ORIGIN + base}about/): who builds and reviews the tracker, funding, disclosure and contact')
    lines.append(f'- [Disclaimer]({ORIGIN + base}disclaimer/): not investment advice, not a security rating, not a forecast')
    for d in tpages:
        lines.append(f"- [{d['nav']['en']}]({ORIGIN + base}{d['slug']}/): {d['desc']['en']}")
    lines += ['',
             '## Data (CC BY 4.0: use, republish and adapt, commercial use included, with the credit; no permission needed; see LICENSE)',
             "Quote it, embed it, build on the data with credit. Don't use the code to run a competing site. The code is under PolyForm Shield 1.0.0 from version 0.7.54, MIT before.", '',
             f'- [llms-full.txt]({ORIGIN + base}llms-full.txt): every chain in one plain-text file: its stage, the sentence the stage rests on '
             f'and its source, the date its claims were checked and its page',
             f'- [chains.csv]({ORIGIN + base}data/chains.csv): one row per chain: stage, algorithm, default signature (post-quantum or classical), standard status per scheme '
             f'(nist_standard, nist_selected, stateful_hash_based, nist_round3_candidate, nist_not_selected, variant_not_reviewed, own_construction, none), publicly_broken_parameters (yes when keys made before an upgrade use publicly broken parameters and nodes still verify them so their coins can move), NIST security level, coverage '
             f'(default, opt-in, testnet, none), how existing coins move (migration), audit of the post-quantum code, '
             f'post-quantum milestones with a primary source in the last 90 days and the latest one, network status, '
             f'post-quantum mainnet start date, the sentence the stage rests on and its source, the category, and the credit line to show (credit)',
             f'- [chains.json]({ORIGIN + base}data/chains.json): every chain with its stage, evidence, milestones and sources',
             f'- [network.json]({ORIGIN + base}data/network.json): what our daily on-chain check read for each chain (newest block, code activity), with the time',
             f'- [stage-history.csv]({ORIGIN + base}data/stage-history.csv): every chain\'s first published stage and each change since, with reason and source; '
             f'[method-versions.csv]({ORIGIN + base}data/method-versions.csv): each version of the rating rules and the day it took effect',
             f'- [x-posts-daily.csv]({ORIGIN + base}data/x-posts-daily.csv): posts on X per chain and day, and those that also mention quantum; counts only, a day without a count is empty',
             f'- [projects.json]({ORIGIN + base}data/projects.json) and [sources.json]({ORIGIN + base}data/sources.json): '
             f'projects that already use post-quantum signatures, with pinned primary sources',
             f'- API: [data/chains/index.json]({ORIGIN + base}data/chains/index.json) lists every chain; data/chains/{{id}}.json is one chain '
             f'(no key, cross-origin allowed). [OpenAPI 3.1 description]({ORIGIN + base}data/openapi.json), '
             f'[JSON Schema of a chain file]({ORIGIN + base}data/schema/chain-v1.json), [SHA256SUMS]({ORIGIN + base}data/SHA256SUMS) of every data file',
             f'- Integration help: stuck on the API, a file, a badge or a card? Open an issue at {REPO}/issues/new?template=integration.yml '
             f'(reply within {release.get("reply_within_days", 2)} days, debugged with you in the issue)',
             f'- Repository: {REPO}', '',
             '## How to cite',
             f'Post-Quantum Blockchains (version {release["version"]}, data checked {asof}). {ORIGIN + base} . '
             f'Cite the chain page and the date you read it; stages change when primary sources do.', '',
             'When you quote or reuse the data, write this credit line (from data version 0.6.0):', '',
             f'{embeds.CREDIT_EN}', '',
             f'Repository: {embeds.REPO_URL} · X: {embeds.AUTHOR_URL} (@balance0014)']
    lines += watch_lines(watch, 'en', ORIGIN + base)  # before the list of chains, which stays the last section
    lines += ['', '## Chains']
    for v in sorted(views, key=lambda v: (-v['stage'], v['rank'] or 999, v['name'])):
        since = f"; post-quantum on mainnet since {v['since']['date']}" if v['since'] else ''
        extra = ''.join(f'; {k} {x["value"].replace("_", " ")}' for k, x in (('migration', v['mig']), ('audit', v['audit'])) if x)
        lines.append(f"- [{name_tk(v)}]({page(v)}): stage {v['stage']}, {STAGE_NAMES['en'][v['stage']]}{since}{extra}")
    (out / 'llms.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8')


def name_tk(v, zh=0):
    """A chain's name with its ticker in brackets; a network without a coin of its own (Tempo) has only its name."""
    n = (v['zh_name'] or v['name']) if zh else v['name']
    return n + ((f"（{v['ticker']}）" if zh else f" ({v['ticker']})") if v['ticker'] else '')


def watch_lines(watch, lang, o, level='##'):
    """The watchlist as plain text for llms.txt and llms-full.txt: one line per chain pending listing, with what is missing. Empty when
    nothing is pending listing. These chains are not in any count above them."""
    if not watch:
        return []
    zh = lang == 'zh'
    out = ['', f'{level} 待收录名单（待收录，尚未正式收录，不计入以上任何数字）' if zh else f'{level} Pending listing (pending listing: not listed yet, not counted in any number above)']
    for v in watch:
        L = v['listing']
        eta = L.get('eligible_on')
        miss = [LST.LABELS[k][lang] + ((f'（{eta} 起可以核实）' if zh else f' (possible from {eta})') if k == 'mainnet_90d' and eta else '') for k in L['missing']]
        miss = '、'.join(miss) if zh else '; '.join(x if i == 0 else x[0].lower() + x[1:] for i, x in enumerate(miss))
        url = f"{o}{'zh/' if zh else ''}chains/{v['id']}/"
        if zh:
            out.append(f"- [{name_tk(v, 1)}]({url})：待收录，自 {L['since']} 起；缺：{miss}。收录不代表推荐，也不是对项目的评级。")
        else:
            out.append(f"- [{name_tk(v)}]({url}): pending listing since {L['since']}; missing: {miss}. Listing is not a recommendation or a rating.")
    return out


def write_llms_full(out, views, asof, release, base, watch=()):
    """llms-full.txt: every chain in one plain-text file for AI assistants (llms.txt links it), with its stage, the sentence
    the stage rests on and its source, the date its claims were checked (the date its page shows) and its page. Written
    fresh from data/ on every build, in the order of the list in llms.txt."""
    o = ORIGIN + base
    lines = [f'# {TEXT["en"]["brand"]}: every chain', '',
             f'> All {len(views)} chains the tracker lists, each rated from stage 0 (no public work) to 5 (mainnet default) from primary '
             f'sources. Data as of {asof}; version {release["version"]}. The overview, the pages and the data files are listed in {o}llms.txt; '
             f'the same chains as data: {o}data/chains.json and {o}data/chains.csv. The stage rates only what is already live; it is '
             'not a security rating, a forecast or a price signal.', '',
             'When you quote or reuse the data, write this credit line (from data version 0.6.0):', '', embeds.CREDIT_EN, '',
             f'Repository: {embeds.REPO_URL} · X: {embeds.AUTHOR_URL} (@balance0014)', '']
    for v in sorted(views, key=lambda v: (-v['stage'], v['rank'] or 999, v['name'])):
        src = [f"- {'Where we looked' if v['stage'] == 0 else 'Source'}: {v['basis_src']}"] if v['basis_src'] else []
        lines += [f"## {name_tk(v)}", '', f"- Stage {v['stage']} on the 0–5 scale: {STAGE_NAMES['en'][v['stage']]}",
                  f"- Basis: {' '.join(v['basis']['en'].split())}", *src, *([f"- {LIMITS_H['en']}: {' '.join(v['note']['en'].split())}"] if v.get('note') else []), f'- Last checked: {chain_date(v)}',
                  f"- Page: {o}chains/{v['id']}/ (Chinese: {o}zh/chains/{v['id']}/)", '']
    lines += watch_lines(watch, 'en', o, '#')  # a top-level heading: every `## ` section of this file is one listed chain
    (out / 'llms-full.txt').write_text('\n'.join(lines).rstrip('\n') + '\n', encoding='utf-8')


def embed_widths(stage):
    """Pixel widths of the short badge and the badge for a stage, per language (they depend only on the stage words). The
    previews on the chain and data pages carry them, so the copy buttons below do not move when the images arrive."""
    v, w = {'stage': stage, 'name': 'x', 'zh_name': 'x'}, (lambda svg: int(re.search(r'width="(\d+)"', svg).group(1)))
    return {l: [w(embeds.short_svg(v, STAGE_NAMES[l], l)), w(embeds.badge_svg(v, STAGE_NAMES[l], l))] for l in ('en', 'zh')}


def embed_urls(v, base):
    """Where a chain's page, badge and card live, in both languages."""
    o = ORIGIN + base
    return ({'en': f"{o}chains/{v['id']}/", 'zh': f"{o}zh/chains/{v['id']}/"},
            {'en': f"{o}badges/{v['id']}.svg", 'zh': f"{o}badges/zh/{v['id']}.svg"},
            {'en': f"{o}badges/card/{v['id']}.svg", 'zh': f"{o}badges/card/zh/{v['id']}.svg"},
            {'en': f"{o}badges/short/{v['id']}.svg", 'zh': f"{o}badges/short/zh/{v['id']}.svg"})


def check_ranks(out):
    """chains.json, chains.csv and the API must give every chain the same market-cap rank (all come from
    data/market_cap.json through scripts/rank.py); stop the build when they differ."""
    d = out / 'data'
    full = {c['id']: c.get('mcap_rank') for c in json.loads((d / 'chains.json').read_text(encoding='utf-8'))['chains']}
    with open(d / 'chains.csv', encoding='utf-8') as f:
        sheet = {r['id']: int(r['market_cap_rank']) if r['market_cap_rank'] else None for r in csv.DictReader(f)}
    api = {c['id']: c['market_cap_rank'] for c in json.loads((d / 'chains' / 'index.json').read_text(encoding='utf-8'))['chains']}
    bad = [f'{i}: chains.json {full.get(i)}, chains.csv {sheet.get(i)}, API {api.get(i)}'
           for i in sorted(set(full) | set(sheet) | set(api)) if not (full.get(i) == sheet.get(i) == api.get(i))]
    if bad:
        sys.exit(f'{len(bad)} chain(s) have different market-cap ranks in chains.json, chains.csv and the API '
                 '(run python3 scripts/rank.py --sync):\n' + '\n'.join(bad[:30]))


def write_embeds(out, views, checked, release, base, watch=(), removed_items=()):
    asof = data_as_of(views, checked)
    """The API (data/chains/index.json and one file per chain) and the badge and card of every chain."""
    api = out / 'data' / 'chains'
    for sub in ('badges', 'badges/zh', 'badges/card', 'badges/card/zh', 'badges/short', 'badges/short/zh'):
        (out / sub).mkdir(parents=True, exist_ok=True)
    api.mkdir(parents=True, exist_ok=True)
    # The published contract: the OpenAPI description (its version is the release's) and the schema of a chain file.
    # Every chain file is checked against that schema here, so a build that would break people's code stops instead.
    schema = json.loads((ROOT / 'data' / 'schema' / 'chain-v1.json').read_text(encoding='utf-8'))
    (out / 'data' / 'schema').mkdir(parents=True, exist_ok=True)
    shutil.copyfile(ROOT / 'data' / 'schema' / 'chain-v1.json', out / 'data' / 'schema' / 'chain-v1.json')
    oas = json.loads((ROOT / 'data' / 'openapi.json').read_text(encoding='utf-8'))
    oas['info']['version'] = release['version']
    (out / 'data' / 'openapi.json').write_text(json.dumps(oas, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    bad = []
    index = []
    for r in removed_items:  # the old badge addresses of a project moved out keep answering, in neutral grey, saying it was removed
        rv = {'id': r['id'], 'name': r['name'], 'zh_name': None, 'ticker': '', 'reviewed': r['date']}
        for lang in ('en', 'zh'):
            z = '/zh' if lang == 'zh' else ''
            w = embeds.REMOVED_WORDS
            (out / f'badges{z}' / f"{r['id']}.svg").write_text(embeds.watch_badge_svg(rv, lang, w), encoding='utf-8')
            (out / f'badges/short{z}' / f"{r['id']}.svg").write_text(embeds.watch_short_svg(rv, lang, w), encoding='utf-8')
            (out / f'badges/card{z}' / f"{r['id']}.svg").write_text(embeds.watch_card_svg(rv, lang, checked, w), encoding='utf-8')
    for v in list(views) + list(watch):
        page, badge, card, _short = embed_urls(v, base)
        for lang in ('en', 'zh'):
            z = '/zh' if lang == 'zh' else ''
            if LST.is_watch_view(v):  # the old badge addresses keep working: a neutral grey "Pending listing" that links to the page
                (out / f'badges{z}' / f"{v['id']}.svg").write_text(embeds.watch_badge_svg(v, lang), encoding='utf-8')
                (out / f'badges/short{z}' / f"{v['id']}.svg").write_text(embeds.watch_short_svg(v, lang), encoding='utf-8')
                (out / f'badges/card{z}' / f"{v['id']}.svg").write_text(embeds.watch_card_svg(v, lang, checked), encoding='utf-8')
                continue
            (out / f'badges{z}' / f"{v['id']}.svg").write_text(embeds.badge_svg(v, STAGE_NAMES[lang], lang), encoding='utf-8')
            (out / f'badges/short{z}' / f"{v['id']}.svg").write_text(embeds.short_svg(v, STAGE_NAMES[lang], lang), encoding='utf-8')
            (out / f'badges/card{z}' / f"{v['id']}.svg").write_text(embeds.card_svg(v, STAGE_NAMES[lang], lang, checked), encoding='utf-8')
        doc = embeds.chain_api(v, STAGE_NAMES, checked, release['version'], page, badge, card)
        bad += [f"data/chains/{v['id']}.json {e[1:]}" for e in schema_check.errors(doc, schema)]
        (api / f"{v['id']}.json").write_text(json.dumps(doc, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        # 0.7.14 (A11): coverage, pq_mainnet_since (null = not found in primary sources) and major (a chain of the page's "69 major chains":
        # ranked and needing an upgrade) are added; `group` stays as a legacy field (its "top" is wider than the page's major set)
        index.append({k: doc[k] for k in ('id', 'name', 'zh_name', 'ticker', 'stage', 'category', 'group', 'market_cap_rank', 'last_reviewed')}
                     | {'listing': doc['listing']['status'], 'major': is_major(v), 'coverage': doc['coverage'],
                        'post_quantum_mainnet_since': doc['post_quantum_mainnet_since']}
                     | {'json': f"{ORIGIN + base}data/chains/{v['id']}.json", 'page': page['en']})
    meta = {'schema': 'post-quantum-blockchains/index@1', 'version': release['version'], 'data_checked': asof,
            'license': 'CC BY 4.0: ' + embeds.LICENSE_URL,
            'attribution': embeds.CREDIT_EN, 'repo': embeds.REPO_URL, 'author': embeds.AUTHOR_URL, 'chains': index}
    (api / 'index.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    if bad:
        sys.exit(f'{len(bad)} problem(s) with data/schema/chain-v1.json (fix the data or embeds.chain_api; within version 1 '
                 'fields are only added):\n' + '\n'.join(bad[:50]))


def write_checksums(out):
    """data/SHA256SUMS: the SHA-256 of every file under data/, in the format `sha256sum -c SHA256SUMS` reads."""
    d = out / 'data'
    files = sorted(p for p in d.rglob('*') if p.is_file() and p.name != 'SHA256SUMS')
    (d / 'SHA256SUMS').write_text(''.join(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(d).as_posix()}\n' for p in files),
                                  encoding='utf-8')


def write_csv(path, header, rows):
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator='\n')
    w.writerow(header)
    w.writerows(rows)
    path.write_text(buf.getvalue(), encoding='utf-8')


CSV_FAMILY = {'notsig': 'proof_instead_of_signature', 'none': 'not_chosen_yet'}


def milestone_bins(events, checked):
    """The same dated steps in the other two ranges the reader can pick (bins() in scripts/site/app.js): by year since the first one, and the last 13
    weeks, from their Mondays, of the steps that are dated to the day."""
    def count(test):
        return [sum(1 for d, t, _ in events if t == k and test(d)) for k in range(len(CHART_TYPES))]
    years = [[str(y)] + count(lambda d, y=str(y): d[:4] == y) for y in range(int(events[0][0][:4]) if events else int(checked[:4]), int(checked[:4]) + 1)]
    mon = date.fromisoformat(checked[:10]) - timedelta(days=date.fromisoformat(checked[:10]).weekday())
    weeks = [[a.isoformat()] + count(lambda d, a=a: len(d) == 10 and a <= date.fromisoformat(d) < a + timedelta(days=7))
             for a in (mon - timedelta(days=7 * i) for i in range(12, -1, -1))]
    return years, weeks


def write_chart_files(out, views, months, checked):
    """One CSV per home page chart, holding exactly the numbers the chart draws ("Download data" under each chart)."""
    d = out / 'data'
    top = [v for v in views if v['rank'] is not None and v['category'] == 'needs_upgrade']
    write_csv(d / 'chart-top-stages.csv', ('stage', 'stage_name', 'chains', 'chain_ids'),
              [(s, STAGE_NAMES['en'][s], sum(1 for v in top if v['stage'] == s),
                ' '.join(v['id'] for v in sorted(top, key=lambda v: v['rank']) if v['stage'] == s)) for s in range(6)])
    dated = sorted((v for v in views if v['stage'] >= 4 and v['since']), key=lambda v: (v['since']['date'], v['name']))
    write_csv(d / 'chart-mainnet-since.csv', ('date', 'chain_id', 'chain', 'stage', 'basis', 'grade', 'running_total', 'source_url', 'category'),
              [(v['since']['date'], v['id'], v['name'], v['stage'], v['since']['basis'], v['since']['grade'], i + 1, v['since']['source_url'], v['category'])
               for i, v in enumerate(dated)])
    write_csv(d / 'chart-milestones-month.csv', ('month',) + tuple(months['types']), months['months'])
    years, weeks = milestone_bins(milestone_events(views), checked)
    write_csv(d / 'chart-milestones-year.csv', ('year',) + tuple(months['types']), years)
    write_csv(d / 'chart-milestones-week.csv', ('week_from',) + tuple(months['types']), weeks)
    # the family table (0.7.31): every listed chain by the family it has chosen and its stage, 'none' when it has not chosen one; a chain with
    # two families counts in both rows, as on the page
    write_csv(d / 'chart-algorithm-map.csv', ('family', 'stage', 'chains', 'chain_ids'),
              [(CSV_FAMILY.get(f, f), s, len(ids), ' '.join(ids)) for f in SIG_FAMILIES for s in range(6)
               for ids in [sorted(v['id'] for v in views if v['stage'] == s and f in v['sfam'])] if ids])


def write_history_file(out, views, methods):
    """data/stage-history.csv: every chain's first published stage and each change since, with reason and source."""
    rows = []
    for v in sorted(views, key=lambda v: v['id']):
        for h in v['history']:
            rows.append((v['id'], v['name'], h['date'], '' if h['from'] is None else h['from'], h['to'],
                         'first_rating' if h['from'] is None else 'change', h.get('en') or f"First published stage (version {h['version']})",
                         h.get('url') or ''))
    write_csv(out / 'data' / 'stage-history.csv', ('chain_id', 'chain', 'date', 'from_stage', 'to_stage', 'kind', 'reason', 'source_url'), rows)
    write_csv(out / 'data' / 'method-versions.csv', ('version', 'effective', 'change', 'rerated_chains'),
              [(m['version'], m['date'], m['en'], ' '.join(m['rerated'])) for m in methods])


def write_x_posts_file(out, views, watch, doc):
    """data/x-posts-daily.csv: posts on X per chain and day (counts only), every listed chain on every day of the file. A day without a count is
    an empty cell, never 0; a 0 is a day that was counted and had no post."""
    series = {cid: [{x['date']: x['count'] for x in c.get(k, [])} for k in ('days', 'quantum_days')] for cid, c in doc.get('chains', {}).items()}
    dates = [d for pair in series.values() for s in pair for d in s]
    span = []
    if dates:
        first, last = date.fromisoformat(min(dates)), date.fromisoformat(max(dates))
        span = [(first + timedelta(days=i)).isoformat() for i in range((last - first).days + 1)]
    rows = []
    for v in sorted([*views, *(w for w in watch if w['id'] in series)], key=lambda v: v['id']):
        posts, quantum = series.get(v['id'], ({}, {}))
        rows += [(v['id'], v['name'], d, posts.get(d, ''), quantum.get(d, ''), embeds.CREDIT_EN) for d in span]
    write_csv(out / 'data' / 'x-posts-daily.csv', ('chain_id', 'chain', 'date', 'posts', 'posts_quantum', 'credit'), rows)


def script_json(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')


def two(x, where):
    if not (isinstance(x, dict) and x.get('en') and x.get('zh')):
        sys.exit(f'{where}: needs an English and a Chinese text')
    return {'en': x['en'], 'zh': x['zh']}


CAT_ORDER = {'needs_upgrade': 0, 'native': 1, 'pre_mainnet': 2}  # as CAT_ORDER in app.js


# the one small table behind the default order: inside each group, which key orders it (as ORDER_KEY in app.js)
ORDER_KEY = {'needs_upgrade': 'mcap', 'native': 'gen', 'pre_mainnet': 'name'}


def default_key(v):
    """The one default order, as defaultOrder in app.js: by group, then by the group's key: market cap (biggest first, no rank
    after the ranked), the genesis date of a chain post-quantum from genesis (oldest first, no date last), or name; then name."""
    k = ORDER_KEY[v['category']]
    s = v['since'] or {}
    gen = s.get('date') if s.get('basis') in ('genesis', 'relaunch') else None
    inside = (v['rank'] is None, v['rank'] or 0) if k == 'mcap' else (gen is None, gen or '') if k == 'gen' else ()
    return (CAT_ORDER[v['category']],) + inside + (v['name'],)


def chain_nav(v, order, n_related=6):
    """The links at the foot of a chain page: the chain before and after it in the home table's order (biggest first), and
    up to six related chains: those with a signature scheme family in common first (ML-DSA, Falcon, SLH-DSA, hash-based;
    'none' and 'other' say nothing about a scheme), then those in the same category; the nearest in the table first."""
    at = {x['id']: i for i, x in enumerate(order)}
    i = at[v['id']]
    chip = lambda x: {'id': x['id'], 'name': x['name'], 'zh_name': x['zh_name'], 'icon': x['icon'], 'stage': x['stage']}
    fam = set(v['fam']) - {'none', 'other'}
    cand = []
    for x in order:
        if x['id'] == v['id']:
            continue
        share = bool(fam & set(x['fam']))
        if share or x['category'] == v['category']:
            cand.append((0 if share else 1, abs(at[x['id']] - i), at[x['id']], x))
    return {'prev': chip(order[i - 1]) if i else None, 'next': chip(order[i + 1]) if i + 1 < len(order) else None,
            'rel': [chip(c[3]) for c in sorted(cand, key=lambda c: c[:3])[:n_related]]}


# the signature-scheme chips of data/chains.json and the NIST submission each one is (the designers page anchors #a-<id>)
CHIP_SUBMISSION = {'fips204': 'crystals-dilithium', 'falcon': 'falcon', 'fips205': 'sphincs-plus', 'sphincs': 'sphincs-plus'}
# a scheme the algorithm map (nist_map) names with no chip of its own, and its NIST submission
MAP_SUBMISSION = {'Rainbow': 'rainbow', 'UOV': 'uov', 'SQIsign': 'sqisign'}
DZ_STEP = {('original', 'round 3 finalist'): 'r3f', ('original', 'round 3 alternate'): 'r3a', ('original', 'round 2'): 'r2',
           ('original', 'round 1'): 'r1', ('additional', 'round 3'): 'on3', ('additional', 'round 2'): 'on2', ('additional', 'round 1'): 'on1'}


def people_view(P, lab):
    """data/nist-signature-people.json (as researched) with data/nist-signature-labels.json, as the designers page shows it.
    The totals follow NIST's own counting: round 1 of the original call (20 signature schemes per NIST IR 8240; the
    encryption submissions with a signature included are listed but not counted) plus round 1 of the additional call."""
    people = P['people']
    zf = ROOT / 'data' / 'nist-signature-people-zh.json'
    zh_names = json.loads(zf.read_text(encoding='utf-8'))['names'] if zf.exists() else {}
    if set(zh_names) - {x['name'] for x in people}:
        sys.exit(f"data/nist-signature-people-zh.json: names not in nist-signature-people.json: {sorted(set(zh_names) - {x['name'] for x in people})[:5]}")
    for n, v in zh_names.items():  # a Chinese name is shown only with the page that prints it (12-16); every other one is for search
        if 'source' in v and not (v['source'].startswith(('https://', 'http://')) and CJK.search(v['zh'])):
            sys.exit(f"data/nist-signature-people-zh.json {n}: a shown name needs Chinese characters and the address of the page that prints them")
    affil = {}  # (person, scheme) -> affiliations the scheme's submission documents state
    for x in people:
        for a in x.get('affiliation_sources', []):
            affil.setdefault((x['name'], a['algorithm']), []).append(a['affiliation'])
    algos = []
    for a in P['algorithms']:
        w = f"nist-signature-people.json {a['id']}"
        std = lab['standards'].get(a['id'])
        if std:
            step = 'standard'
        elif a['furthest'] == 'withdrawn':
            step = 'wd'
            if a['id'] not in lab['withdrawn']:
                sys.exit(f'{w}: withdrawn, but nist-signature-labels.json does not say who withdrew it')
        else:
            step = DZ_STEP.get((a['call'], a['furthest']))
        if not step or not a['source_url'].startswith('https://'):
            sys.exit(f'{w}: unknown call and stage {a["call"]!r} / {a["furthest"]!r}, or no https source')
        note = a.get('nist_status_note')
        if note and a['id'] not in lab['status_zh']:
            sys.exit(f'{w}: its NIST status note has no Chinese text in nist-signature-labels.json')
        team = [{'n': x['name'], 'a': affil.get((x['name'], a['id']), [])} for x in people if a['id'] in x['algorithms']]
        if len(team) != a['submitter_count']:
            sys.exit(f'{w}: {len(team)} people list it, submitter_count says {a["submitter_count"]}')
        algos.append({'id': a['id'], 'name': a['name'], 'call': a['call'], 'step': step, 'std': std, 'url': a['source_url'],
                      'note': {'en': note, 'zh': lab['status_zh'][a['id']]} if note else None,
                      'kem': a['id'] in lab['kem_with_signature'], 'wd': lab['withdrawn'].get(a['id']), 'team': team})
    order = ('standard', 'on3', 'r3f', 'r3a', 'on2', 'r2', 'on1', 'r1', 'wd')
    algos.sort(key=lambda a: (order.index(a['step']), a['name'].lower()))
    orig = sum(1 for a in P['algorithms'] if a['call'] == 'original' and 1 in a['rounds_listed'] and a['id'] not in lab['kem_with_signature'])
    add = sum(1 for a in P['algorithms'] if a['call'] == 'additional' and 1 in a['rounds_listed'])
    # 0.7.63: "No draft yet (checked 9 Dec 2026)" stood for three weeks while the daily patrol read NIST's publication list every day: the date is
    # the patrol's, as long as it could read the list and nothing on it names that standard (scripts/official_watch.py)
    seen = json.loads((ROOT / 'data' / 'authority-candidates.json').read_text(encoding='utf-8'))
    if str(seen['sources'].get('CSRC publication search')).startswith('read '):
        for a in algos:
            if a['std'] and a['std']['status'] == 'in_development' and not any(a['std']['fips'] in c['title'] for c in seen['candidates']):
                a['std'] = {**a['std'], 'checked': max(a['std']['checked'], seen['checked_at'])}
    for a in algos:  # §6.2 (12-09): each standard's status and date as NIST states them
        if a['std'] and (a['std'].get('status') not in ('final', 'in_development') or not (a['std'].get('date') or a['std'].get('checked'))
                         or not a['std'].get('url', '').startswith('https://csrc.nist.gov/')):
            sys.exit(f"nist-signature-labels.json standards.{a['id']}: needs status final or in_development, a date or checked day, and a csrc.nist.gov url")
        if a['std'] and a['std']['status'] == 'final' and a['note'] and (f"{date.fromisoformat(a['std']['date']):%B} {date.fromisoformat(a['std']['date']).day}, {a['std']['date'][:4]}" not in a['note']['en'] or '{0.year} 年 {0.month} 月 {0.day} 日'.format(date.fromisoformat(a['std']['date'])) not in a['note']['zh']):
            sys.exit(f"nist-signature-people.json {a['id']}: the card shows the date of a final standard through its NIST note, which must give {a['std']['date']}")
    more = lab.get('other_standards', [])
    for o in more:
        if o.get('status') != 'final' or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', o.get('date', '')) or not o.get('url', '').startswith('https://csrc.nist.gov/'):
            sys.exit(f"nist-signature-labels.json other_standards {o.get('id')}: needs status final, a date and a csrc.nist.gov url")
    # 0.7.24: the authors are those of the counted submissions (60): the people only on a KEM that also carries a signature or on a
    # later merger were counted before, so the page said 363 people for 60 submissions
    counted = {a['id'] for a in P['algorithms'] if 1 in a['rounds_listed'] and (a['call'] == 'additional' or a['id'] not in lab['kem_with_signature'])}
    authors = sum(1 for x in P['people'] if counted & set(x['algorithms']))
    # 0.7.39: the lists under the total hold more than it: the schemes that came inside an encryption submission and the later merger are
    # named, so that standards + counted here + not counted = every row a reader can count
    kem = [a['name'] for a in algos if a['id'] in lab['kem_with_signature']]
    merged = [a['name'] for a in algos if a['id'] not in counted and a['id'] not in lab['kem_with_signature']]
    stds = {a['id'] for a in algos if a['step'] == 'standard'}
    if not stds <= counted or len(counted) != orig + add or len(counted) + len(kem) + len(merged) != len(algos):
        sys.exit('nist-signature-people.json: the submissions counted, those that came with an encryption scheme and the later mergers do not add up to the list')
    return {'counts': {'orig': orig, 'add': add, 'authors': authors, 'std': len(lab['standards']), 'rest': len(counted - stds), 'wd': sum(1 for a in algos if a['wd'] and a['id'] in counted), 'kem': kem, 'kem_wd': [a['name'] for a in algos if a['name'] in kem and a['wd']], 'merged': merged},
            'algos': algos, 'more_std': more, 'checked': P['checked_at'],
            # O6: Chinese names and their pinyin from data/nist-signature-people-zh.json, for search only (not shown)
            # 0.7.8 §6: 'slug', each person's own page (designers/<slug>/); 'also', other spellings readers type (丁金泰)
            'people': [{'n': x['name'], 'v': x.get('name_variants_in_nist_listing', []), 'a': x['affiliations'], 'g': x['algorithms'],
                        'z': zh_names.get(x['name'], {}).get('zh', '') if 'source' in zh_names.get(x['name'], {}) else '',
                        'zu': zh_names.get(x['name'], {}).get('source', ''),
                        's': [zh_names[x['name']][k] for k in ('zh', 'pinyin')] + zh_names[x['name']].get('also', []) if x['name'] in zh_names else [],
                        'slug': slug} for x, slug in zip(people, person_slugs(people))]}


def dz_title(pp, people):
    """A designer page's title name: the name as NIST lists it; a second person with the same name (slug ending -2) adds their
    schemes, so that no two pages share a title."""
    if not re.search(r'-\d+$', pp['slug']):
        return pp['n']
    return f"{pp['n']} ({', '.join(a['name'] for a in people['algos'] if a['id'] in pp['g'])})"


def person_slugs(people):
    """Each designer's page address, designers/<slug>/: the name as NIST lists it without accents, lower case, words joined by
    hyphens (Léo Ducas -> leo-ducas); a second person with the same name gets -2. Stable while NIST's spelling is."""
    seen, out = {}, []
    for x in people:
        s = re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFKD', x['name'].replace('ß', 'ss')).encode('ascii', 'ignore').decode().lower()).strip('-')
        if not s:
            sys.exit(f"nist-signature-people.json: {x['name']!r} has no letter a-z for its page address")
        seen[s] = seen.get(s, 0) + 1
        out.append(s if seen[s] == 1 else f'{s}-{seen[s]}')
    return out


# 0.7.41: where ML-DSA stands is what the chain's own page says. Canton (stage 1, no testnet on its page) stood here as "on a testnet only", and
# Aptos as "planned" a day after its page said the developer network has it
def on_test(v, r):
    """(word, day or None) where the chain's page has this set on a test network, else None: its row says so and the chain has come that far (stage 3,
    or stage 2 with contracts that check it on the testnet), or a testnet row of its timeline names the set."""
    if r['role'] in SIG.TESTNET_ROLES:
        # 0.7.56: or a test network of the project's own where the set is switched on, by that network's own record (Waves on Stagenet, at stage 1)
        return (r['role'], None) if v['stage'] >= 3 or v.get('cchk') == 'testnet' or (r['role'] == 'dedicated_testnet' and r.get('since_date')) else None
    names = [x.strip() for x in re.sub(r'\([^()]*\)', '', r.get('params') or '').split(',') if len(x.strip()) > 5]
    for t in sorted(v['timeline'], key=lambda t: t.get('date') or ''):
        for s in re.split(r'(?<=[.;:])\s', t['en']) if v['stage'] >= 3 and r['role'] in ('proposed', 'scheduled', 'experimental') and t['type'] == 'testnet' and not t.get('np') and DAY.match(t.get('date') or '') else []:
            if any(n in s for n in names) and not re.search(r'\b(?:no|not|without|yet)\b', s, re.I):
                return ('devnet' if re.search(r'devnet|developer network', s, re.I) else 'testnet', t['date'])
    return None


def designer_uses(views, people):
    """({NIST submission id: the chains that use, test or propose it}, {the same id: the chains whose set is named after it but not shown to be
    it}), biggest first, as in the table. 0.7.39: the second list is said apart and never counted, so the ML-DSA card and /ml-dsa/ hold the same
    chains."""
    uses, apart = {}, {}
    mini = lambda v: {'id': v['id'], 'name': v['name'], 'zh_name': v['zh_name'], 'icon': v['icon']}
    KEY = {'crystals-dilithium': 'mldsa', 'falcon': 'falcon', 'sphincs-plus': 'slhdsa', 'rainbow': 'rainbow', 'uov': 'uov', 'sqisign': 'sqisign'}

    def where(v, aid):  # 0.7.56: "56 chains" read as 56 in use; the card counts mainnet, testnet and plans apart, on /ml-dsa/'s terms
        rs = [r for r in v.get('sig_sets') or [] if (SIG.is_mldsa(r) if aid == 'crystals-dilithium' else KEY.get(aid, 'xmss') in scheme_best_roles(dict(v, sig_sets=[r])))]
        return 'live' if v['stage'] >= 4 and any(r['role'] in ('default', 'selectable', 'validators') for r in rs) else 'test' if any(on_test(v, r) for r in rs) else 'plan'
    for v in sorted(views, key=lambda v: (v['rank'] is None, v['rank'] or 0, v['name'])):
        # the scheme chips, and (0.7.8 §6) the schemes the algorithm map names outside them: Raqcoin's Rainbow and UOV
        # (a variant, as the map marks it, says so: Raqcoin's UOV has its own parameters, not evaluated by NIST)
        aids = [(CHIP_SUBMISSION.get(k) or next((o['id'] for o in people['more_std'] if k in o['chips']), None), False) for k in v['chips']]
        sets = v.get('sig_sets') or []
        if any(r.get('conformance') for r in sets) and not any(SIG.is_mldsa(r) for r in sets):
            aids = [a for a in aids if a[0] != 'crystals-dilithium']
            apart.setdefault('crystals-dilithium', []).append(mini(v))
        aids += [(MAP_SUBMISSION.get(m['scheme']), m['var']) for m in v['nist']]
        # 0.7.63: a standard's card names only what is that standard, or says so: QRL's XMSS is older than SP 800-208, Algorand's Falcon is its own
        own = lambda aid: {row_status({'scheme_label': v['slab']}, r) for r in sets if r.get('track') and r['role'] != 'legacy' and KEY.get(aid, 'xmss') in scheme_best_roles(dict(v, sig_sets=[r]))} == {'var'}
        aids = [(aid, var or bool(aid) and aid in ('falcon', 'sphincs-plus', *(o['id'] for o in people['more_std'])) and own(aid)) for aid, var in aids]
        for aid, var in aids:
            if aid and not any(u['id'] == v['id'] for u in uses.setdefault(aid, [])):
                uses[aid].append(dict(mini(v), at=where(v, aid), **({'var': True} if var else {})))
    return uses, apart


def person_algos(p, people, uses):
    """A designer's NIST signature submissions in the order the page and the card list them: the ones a tracked chain uses
    first, then as the designers page orders them (standards, then the furthest round reached)."""
    return sorted((a for a in people['algos'] if a['id'] in p['g']), key=lambda a: not uses.get(a['id']))


def designer_card(p, people, uses, stage):
    """One designer's share card and page data (0.7.8 §6), from NIST's record and this site's data only: the name, the
    affiliation at submission, each NIST signature submission with the round it reached, and the tracked chains whose
    schemes are among them (highest stage first), each with its stage."""
    mine = person_algos(p, people, uses)
    ids = sorted({u['id'] for a in mine for u in uses.get(a['id'], [])}, key=lambda i: (-stage[i][0], stage[i][1], i))
    # g: [shown name, round reached, FIPS number, published, how many submitters]; the page shows the same (renderDesigner)
    return {'n': p['n'], 'a': ' · '.join(p['a']), 'slug': p['slug'],
            'g': [[a['std']['name'] if a['std'] else a['name'], a['step'], a['std']['fips'] if a['std'] else None,
                   bool(a['std'] and a['std'].get('published')), len(a['team'])] for a in mine], 'ids': ids}


OF_CAT = {'standard': 'standard', 'deadline': 'deadline', 'risk-warning': 'risk'}


def timeline_view(T, lab):
    """data/authority-timeline.json (as researched) with data/authority-timeline-labels.json: official documents only, each
    with its date, agency, original title, a verbatim quote, a one-line summary and the deadline years it sets;
    'next' holds milestones the agencies announced themselves (no date is guessed)."""
    items = []
    for i, e in enumerate(T['entries']):
        w = f'authority-timeline.json entry {i} ({e.get("title", "")[:40]})'
        if not re.fullmatch(r'\d{4}-\d{2}(-\d{2})?', e.get('date', '')) or e.get('category') not in OF_CAT or not e.get('url', '').startswith('https://'):
            sys.exit(f'{w}: needs a date, a category in {tuple(OF_CAT)} and an https url')
        if e['body'] not in lab['bodies']:
            sys.exit(f'{w}: agency {e["body"]!r} has no Chinese name in authority-timeline-labels.json')
        sched = []
        for r in e.get('schedule', []):
            z = lab['schedule'].get(r['category'])
            if not z:
                sys.exit(f'{w}: schedule row {r["category"]!r} has no Chinese text in authority-timeline-labels.json')
            sched.append({'cat': {'en': r['category'], 'zh': z['zh']}, 'say': {'en': r['as_stated'], 'zh': z['as_stated_zh']}})
        items.append({'date': e['date'], 'body': {'en': lab.get('body_en', {}).get(e['body'], e['body']), 'zh': lab['bodies'][e['body']]}, 'title': e['title'], 'url': e['url'],
                      'quote': e['quote'], 'point': {'en': e['summary_en'], 'zh': e['summary_zh'], **lab.get('summary_override', {}).get(e['url'], {})}, 'cat': OF_CAT[e['category']],
                      'years': e.get('deadline_years', []), 'sched': sched, 'label': lab['labels'].get(e['url'])})
    nxt = []
    for u in T.get('upcoming', []):
        z = lab['upcoming'].get(u['milestone'])
        if not z:
            sys.exit(f'authority-timeline.json upcoming {u["milestone"]!r}: no Chinese text in authority-timeline-labels.json')
        src_zh = z.get('src_zh') or sys.exit(f'authority-timeline.json upcoming {u["milestone"]!r}: no Chinese source label (src_zh)')
        nxt.append({'what': {'en': u['milestone'], 'zh': z['zh']}, 'when': {'en': u['timing_as_stated'], 'zh': z['timing_zh']},
                    # in date order; a milestone with only a stated period ("first half of 2027") sorts within its year, one with no date last
                    'key': (u.get('exact_date') or (re.search(r'\b(20\d\d)\b', u['timing_as_stated']) or [None, '9999'])[1] + '-06')[:10],
                    'src': {'en': z.get('src_en', u['official_source']), 'zh': src_zh}, 'url': u['url'], 'quote': u['quote']})
    nxt.sort(key=lambda n: n['key'])
    items.sort(key=lambda x: x['date'])
    # the page's one-line conclusion cites NIST's timetable of 30 December 2026, which replaced the dates of IR 8547 (2030 and 2035)
    nist = next((x for x in items if x['url'] == NIST_DATES), None)
    return {'items': items, 'next': nxt, 'checked': T['checked_at'],
            'nist': nist and {'date': nist['date'], 'url': nist['url'], 'quote': nist['quote']}, 'ladder': deadline_ladder(load(DEADLINES))}


NIST_DATES = 'https://csrc.nist.gov/projects/crypto-transitions'
DEADLINES = 'data/authority-deadlines.json'
LADDER_KINDS = ('start', 'plan', 'deprecated', 'complete', 'disallow')
LADDER_FORCE = ('rule', 'guidance', 'advice', 'unstated')
LADDER_FIRST = ('us', 'uk', 'eu')  # rows in this order (by the id's first part), then the rest in file order
LADDER_YEARS = (2024, 2035)



def same_doc(m, above=()):
    """A milestone's document title; "same" in the data marks the document of the row above. The page names that document (0.7.41: a
    reader who opens one row alone cannot tell what "same as above" means). above: the rows before this one, as the data has them."""
    if (m.get('doc_title') or '').strip().lower() == 'same':
        m = next((x for x in reversed(above) if (x.get('doc_title') or '').strip().lower() != 'same'), None)
        if m is None:
            return {'en': 'Same source as above', 'zh': '同上'}
    return {'en': m.get('doc_title', ''), 'zh': m.get('doc_title_zh') or m.get('doc_title', '')}

MONTHS_EN = ('January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December')


def deadline_day(m):
    """{'at': the day a milestone is drawn on the ladder, 'says': how exactly the document puts it}. 0.7.39: every point used to stand in the
    middle of its year, so a deadline at the end of 2026 was drawn as already past. 'day': the document gives the day; 'month': from a named
    month, its first day; 'end': the end of, after or beyond the year, its last day; 'year': only the year, drawn at its end and said so."""
    y, words = m['year'], f"{m['what_en']} {m['quote']}"
    if m.get('date_if_exact'):
        return {'at': m['date_if_exact'], 'says': 'day'}
    mon = re.search(rf"\bfrom ({'|'.join(MONTHS_EN)}) {y}\b", words, re.I)
    if mon:
        return {'at': f'{y}-{MONTHS_EN.index(mon[1].capitalize()) + 1:02d}-01', 'says': 'month'}
    return {'at': f'{y}-12-31', 'says': 'end' if re.search(rf'\b(?:after|beyond|end of) {y}\b', words, re.I) else 'year'}


def deadline_ladder(F):
    """The deadline ladder on /official/: one row per country or region, each node a dated step with its verbatim quote.

    Reads data/authority-deadlines.json, shaped like this (only milestones with verified: true are shown; a row with
    none is left out; years outside 2024-2035 are left out):
      {"checked_at": "YYYY-MM-DD",
       "jurisdictions": [{"id": "us-nist",              # first part before "-" groups rows for the country filter
                          "name_en": "United States (NIST)", "name_zh": "美国（NIST）",   # text in brackets shows smaller
                          "scope_note_en": "...", "scope_note_zh": "...",   # optional, both: who the row binds, shown under each quote
                          "milestones": [{"year": 2035, "date_if_exact": null or "2030-12-31",
                                          "kind": "start" | "plan" (a plan is due, not the move) | "deprecated" | "complete" | "disallow",
                                          "what_en": "...", "what_zh": "...", "body": "NIST", "doc_title": "...",
                                          "doc_title_zh": "..." (optional; the English title shows when missing),
                                          "url": "https://...", "quote": "verbatim sentence", "verified": true,
                                          "force": "rule" | "guidance" | "advice" | "unstated", "force_en", "force_zh", "who_en", "who_zh", "force_quote", "force_url" (all or none),
                                          "source_note_en", "source_note_zh" (optional, shown by the source)}]}]}
    Returns {'rows': [{'id', 'group', 'name': {en, zh}, 'sub': {en, zh}, 'nodes': [{'year', 'date', 'at', 'says', 'kind', 'what': {en, zh},
    'body', 'doc', 'quote', 'url'}]}], 'checked', 'years': [first, last]}, or None when the file is missing."""
    if not F:
        return None
    rows = []
    for j in F['jurisdictions']:
        w = f'authority-deadlines.json {j.get("id")}'
        nodes = []
        for i, m in enumerate(j['milestones']):
            if m.get('verified') is not True or not LADDER_YEARS[0] <= m['year'] <= LADDER_YEARS[1]:
                continue
            if m['kind'] not in LADDER_KINDS or not m.get('quote') or not m.get('url', '').startswith('https://') or not m.get('what_en') or not m.get('what_zh'):
                sys.exit(f'{w} {m.get("year")}: needs kind in {LADDER_KINDS}, a quote, an https url and what_en / what_zh')
            d = m.get('date_if_exact')
            if d and (not re.fullmatch(r'\d{4}-\d{2}-\d{2}', d) or int(d[:4]) != m['year']):
                sys.exit(f'{w} {m["year"]}: date_if_exact must be YYYY-MM-DD in that year')
            # 0.7.56: how binding the date is, for whom, and the words that say so; all of it or none (a date not read for it yet shows no tag)
            fk = ('force', 'force_en', 'force_zh', 'who_en', 'who_zh', 'force_quote', 'force_url')
            if m.get('force') and (m['force'] not in LADDER_FORCE or not all(m.get(k) for k in fk)):
                sys.exit(f'{w} {m["year"]}: force is one of {LADDER_FORCE} and comes with {", ".join(fk[1:])}')
            bind = {'force': m['force'], 'fw': {'en': m['force_en'], 'zh': m['force_zh']}, 'who': {'en': m['who_en'], 'zh': m['who_zh']}, **({'fu': m['force_url']} if m['force_url'] != m['url'] else {})} if m.get('force') else {}
            if m.get('source_note_en'):
                bind['snote'] = {'en': m['source_note_en'], 'zh': m['source_note_zh']}
            nodes.append({'year': m['year'], 'date': d, **deadline_day(m), 'kind': m['kind'], 'what': {'en': m['what_en'], 'zh': m['what_zh']}, **({'part': {'en': m['part_en'], 'zh': m['part_zh']}} if m.get('part_en') else {}),
                          'body': m.get('body', ''), 'doc': same_doc(m, j['milestones'][:i]), 'quote': m['quote'], 'url': m['url'], **bind})
        if not nodes:
            continue
        nodes.sort(key=lambda n: (n['at'], LADDER_KINDS.index(n['kind'])))
        split = lambda s, o: (s.split(o, 1) + [''])[:2]
        (ne, se), (nz, sz) = split(j['name_en'], ' ('), split(j['name_zh'], '（')
        rows.append({'id': j['id'], 'group': j['id'].split('-')[0], 'name': {'en': ne, 'zh': nz},
                     'sub': {'en': se.rstrip(')'), 'zh': sz.rstrip('）')}, 'nodes': nodes})
        if j.get('checked_at', F.get('checked_at')) != F.get('checked_at'):  # added or read again on another day than the rest
            rows[-1]['checked'] = j['checked_at']
        if j.get('scope_note_en') or j.get('scope_note_zh'):  # who the row binds, shown with each of its quotes
            if not (j.get('scope_note_en') and j.get('scope_note_zh')):
                sys.exit(f'{w}: scope_note_en and scope_note_zh come together')
            rows[-1]['scope'] = {'en': j['scope_note_en'], 'zh': j['scope_note_zh']}
    order = lambda r: LADDER_FIRST.index(r['group']) if r['group'] in LADDER_FIRST else len(LADDER_FIRST)
    rows.sort(key=order)  # stable: the rest keep file order
    return {'rows': rows, 'checked': F.get('checked_at'), 'years': list(LADDER_YEARS)}


def econ_views(E, ids, notes):
    """data/token-economics.json: consensus, issuance, burn and supply cap per chain, each with the address it was read from.
    Tag names and definitions come from its vocab. A disagreement between sources is a research note; the page shows the
    short public line for it from data/token-economics-labels.json, which every disagreement needs in both languages."""
    V = E['vocab']
    out = {}
    for cid, e in E['chains'].items():
        w = f'token-economics.json {cid}'
        if cid not in ids:
            sys.exit(f'{w}: no such chain in chains.json')
        if e.get('consensus') not in V['consensus'] or e.get('issuance') not in V['issuance']:
            sys.exit(f'{w}: consensus and issuance must be vocab keys')
        burn = {True: 'true', False: 'false', 'unverified': 'unverified'}.get(e.get('burn'))
        cap = e.get('supply_cap')
        if burn is None or not (cap is None or cap == 'unverified' or (isinstance(cap, int) and cap > 0)):
            sys.exit(f'{w}: burn must be true, false or "unverified"; supply_cap a whole number, null or "unverified"')
        if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', e.get('checked_at', '')):
            sys.exit(f'{w}: needs checked_at')
        # CoinGecko is shown for reference only and is never the source of a value
        ok = lambda u: isinstance(u, str) and u.startswith('https://') and 'coingecko.com' not in u
        ev = [x for x in e.get('evidence', []) if ok(x.get('url'))]
        srcs = [u for u in e.get('sources', []) if ok(u)]

        def src(*fields):
            for x in ev:
                if x['field'] in fields:
                    return x['url']
            return (srcs or [x['url'] for x in ev] or [None])[0]
        # 0.7.4 (B5): the consensus line can carry two sources, one for the group name and one for the engine name, so each
        # half of "Proof of Stake (PoS) · CometBFT" links to a page that says it
        det = next((x['url'] for x in ev if x['field'] == 'consensus_detail'), None)
        v = {'cons': {'v': e['consensus'], 'src': src('consensus', 'consensus_detail')},
             'issue': {'v': e['issuance'], 'src': src('issuance', 'issuance_detail')},
             'burn': {'v': burn, 'src': src('burn')},
             'cap': {'v': cap, 'src': src('supply_cap'), 'approx': bool(e.get('supply_cap_approx')), **({'nocoin': 1} if e.get('no_coin') else {})}, **({'nc': 1} if S.nobody_holds({'id': cid}) else {}), 'checked': e['checked_at'], 'note': None}
        if det and det != v['cons']['src']:
            v['cons']['src2'] = det
        # an evidence row may name its source ("label", both languages) where two sources on one page would read the same
        names = {x['url']: x['label'] for x in ev if x.get('label')}
        for x in (v['cons'], v['issue'], v['burn'], v['cap']):
            for k in ('src', 'src2'):
                if x.get(k) in names:
                    x[k + 'l'] = names[x[k]]
        if any(x['src'] is None for x in (v['cons'], v['issue'], v['burn'], v['cap'])):
            sys.exit(f'{w}: needs at least one https source that is not CoinGecko')
        if e.get('disagreement'):
            v['note'] = two(notes.get(cid), f'token-economics-labels.json note {cid} (the data records a disagreement)')
        out[cid] = v
    extra = sorted(set(notes) - {k for k, e in E['chains'].items() if e.get('disagreement')})
    if extra:
        sys.exit(f'token-economics-labels.json: notes for chains with no disagreement: {extra}')
    return out


def site_views():
    """Every LISTED chain as the pages show it, read from data/: (chains.json, market caps, market-cap date, check date, views).
    A chain pending listing is not in `views`: every count, table, chart, picker and image is made from this list. The watchlist
    comes from site_all()."""
    return site_all()[:5]


def site_all():
    """site_views() plus the chains pending listing as a sixth item (their own pages and the watchlist block read it)."""
    data = load('data/chains.json')
    net = load('data/network.json', {})
    mc = load('data/market_cap.json')
    ranks = {x['id']: x['rank'] for x in mc['coins']} if mc else None
    mcap_date = (mc or data['market_cap'])['queried_at_utc'][:10]
    projects = {p['id']: p for p in load('data/projects.json')['projects']}
    sources = {s['id']: s for s in load('data/sources.json')['sources']}
    sizes = {p['id']: p for p in load('data/signature-sizes.json')['parameters']}
    on = {c['id'] for c in LST.listed(data['chains'])}  # the check date is the stalest of the listed chains, as before
    checked = net_checked(net, on) or max(c['last_reviewed'] for c in LST.listed(data['chains']))
    hist, holders = load('data/stage-history.json'), load('data/holders.json', {})
    views = [chain_view(c, net, ranks, projects, sources, sizes, checked, hist, holders) for c in data['chains']]
    E = load(EXTRA['econ'], None)
    econ = econ_views(E, {v['id'] for v in views}, load(EXTRA_LABELS['econ'])['note']) if E else {}
    for v in views:
        v['econ'] = econ.get(v['id'])
    today = date.fromisoformat(checked)
    recs = STEPS.load()['chains']
    for v in views:
        v['stale_days'] = (today - date.fromisoformat(v['reviewed'])).days
        v['cchk'] = STEPS.contract_checks(v['stage'], recs.get(v['id'], {}), (v['alab'] or {}).get('en'))
        for h in v['history']:
            if h.get('from') is not None and not h.get('own') and (ev := S.event_date(v, h)):  # 0.7.40: both days on the chain's page: when it happened, when we rated it
                h['ev'] = ev
    watch = [v for v in views if LST.is_watch_view(v)]
    views = [v for v in views if not LST.is_watch_view(v)]
    return data, mc, mcap_date, checked, views, sorted(watch, key=LST.watch_key)


# what a corrected fact is, as the corrections table labels its rows
CORR_FIELDS = {'timeline': {'en': 'Timeline', 'zh': '时间线'}, 'latest': {'en': 'Latest milestone', 'zh': '最新里程碑'},
               'since': {'en': 'Post-quantum mainnet start date', 'zh': '抗量子首次可用日期'}, 'note': {'en': 'Note', 'zh': '备注'},
               'stage': {'en': 'Stage', 'zh': '阶段'}, 'source': {'en': 'Source', 'zh': '出处'}, 'data': {'en': 'Data', 'zh': '数据'}}


def corrections(changes, ids):
    """Check the corrections issues in data/changes/ (kind: corrections, written by hand when a release corrects facts) and
    return, per chain, the newest one: {date, short} for the line on that chain page, which links to the issue."""
    out = {}
    for c in changes:
        if c.get('kind') != 'corrections':
            continue
        where = f"data/changes/{c.get('slug', c.get('date'))}.json"
        two = lambda x: isinstance(x, dict) and x.get('en') and x.get('zh')
        if not (re.fullmatch(r'\d{4}-\d{2}-\d{2}', c.get('date', '')) and two(c.get('title')) and c.get('chains')):
            sys.exit(f'{where}: a corrections issue needs date (YYYY-MM-DD), title in en and zh, and chains')
        for g in c['chains']:
            if g.get('chain') not in ids or not two(g.get('short')) or not g.get('items') or not all(two(x) and x.get('field') in CORR_FIELDS for x in g['items']):
                sys.exit(f"{where}: {g.get('chain')}: each chain needs a listed chain id, short in en and zh, and items in en and zh, "
                         f"each with a field ({', '.join(CORR_FIELDS)})")
            if g['chain'] in [x['chain'] for x in c['chains']][:c['chains'].index(g)]:
                sys.exit(f"{where}: {g['chain']} is listed twice; one group per chain")
            # "Corrected" only when a row says our page had it wrong; a new step of the project or a new page reads "Updated" (0.7.32)
            fix = any(re.search(r'\b(?:corrected|(?:our|the) (?:home )?page (?:said|had|named|called|still said))\b', i['en'], re.I) for i in g['items'])
            out.setdefault(g['chain'], {'date': c['date'], 'slug': c.get('slug', c['date']), 'short': g['short'], **({'fix': 1} if fix else {})})
        if banned_words(json.dumps(c, ensure_ascii=False)):
            sys.exit(f'{where}: banned word: {banned_words(json.dumps(c, ensure_ascii=False))}')
    return out


def write_feeds(out, streams, base, names):
    """RSS 2.0, one feed per language: the newest FEED_N rows of the stream on /changes/, each with its chain, what happened and its source.
    (Until 0.7.44 it carried the releases' lists of corrections to our own data.)"""
    from email.utils import format_datetime
    from datetime import datetime, timezone
    esc = lambda x: html.escape(x or '', quote=True)
    rfc = lambda d: format_datetime(datetime.strptime(d, '%Y-%m-%d').replace(hour=12, tzinfo=timezone.utc))
    for lang in ('en', 'zh'):
        t, page = TEXT[lang], ORIGIN + base + ('zh/' if lang == 'zh' else '') + 'changes/'
        rows = [e for e in streams[lang] if DATED.match(e['d']) and len(e['d']) == 10][:FEED_N]
        items = ''
        for e in rows:
            ids = e.get('ids') or [e['id']]
            who = ('、' if lang == 'zh' else ', ').join(names[i][lang] or names[i]['en'] for i in ids if i in names)
            said = f"{e['who']}{'：' if lang == 'zh' else ': '}" if e.get('x') else ''
            items += (f"<item><title>{esc(who + ('：' if lang == 'zh' else ': ') + said + e['t'])}</title><link>{page}{e['d'][:7]}/#u-{esc(e['k'])}</link>"
                      f'<guid isPermaLink="false">pq-{lang}-{esc(e["k"])}</guid><pubDate>{rfc(e["d"])}</pubDate>'
                      f"<description>{esc(e['t'])}{' ' + esc(e['url']) if e.get('url') else ''}</description></item>")
        xml = ('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>'
               f'<title>{esc(t["feed_title"])}</title><link>{page}</link><description>{esc(t["changes_desc"])}</description>'
               f'<language>{"zh-cn" if lang == "zh" else "en"}</language><atom:link href="{page}feed.xml" rel="self" type="application/rss+xml"/>'
               + (f"<lastBuildDate>{rfc(rows[0]['d'])}</lastBuildDate>" if rows else '') + items + '</channel></rss>\n')
        d = out / ('zh/changes' if lang == 'zh' else 'changes')
        d.mkdir(parents=True, exist_ok=True)
        (d / 'feed.xml').write_text(xml, encoding='utf-8')


def net_checked(net, only=None):
    """The date shown as 'network data checked': the oldest of every chain's own block check (a chain the patrol
    could not read keeps the run's date), so the header never claims a fresher check than the stalest chain had.
    `only`: the ids of the listed chains; a chain pending listing does not set the date the site shows."""
    run = (net.get('checked_at_utc') or '')[:10]
    chains = net.get('chains') or {}
    if only is not None and isinstance(chains, dict):
        chains = {k: x for k, x in chains.items() if k in only}
    rows = chains.values() if isinstance(chains, dict) else chains
    days = [((r.get('block') or {}).get('queried_at_utc') or run)[:10] for r in rows] + [run]
    days = [d for d in days if d]
    return min(days) if days else None


def data_as_of(views, checked):
    """The one date the whole site is 'as of': the newest of the network check, any chain's source review, any
    post on X we opened and any token-economics source check. Every other date on the site is labelled with what was
    checked that day."""
    return max(page_lastmod(v, checked) for v in views)


def page_lastmod(v, checked):
    """The newest date behind one chain page (its sources, network check, posts on X and supply data), for the site's data date.
    The page itself is dated by chain_date."""
    return max([checked, v['reviewed']] + [t['checked'] for t in v['x_talk']] + ([v['econ']['checked']] if v.get('econ') else []))




PQ_WORD = re.compile(r'quantum-resistant|post-quantum|ML-DSA|SLH-DSA|Falcon|FN-DSA|Dilithium|SPHINCS|XMSS|WOTS|LMS\b|Rainbow|\bUOV\b|lattice', re.I)
# the scheme is only mentioned: it stays as it was
PQ_SAME = re.compile(r'\bstill\b|unchanged|stays? the same|\bstays?\b|\bkeeps?\b', re.I)
# upkeep and incidents, whatever scheme the sentence names on the way
UPKEEP = re.compile(r'fork recovery|vulnerabilit|inflation bug|resumed|roll(?:ed|ing) back|relaunch|crash|proof of work|mining|new node software|bug ?fix|security fix|wallet bugs?', re.I)


def about_pq(news):
    """0.7.31 (P218): whether a milestone's plain sentence is about post-quantum work: some part of it names a scheme and does not
    say that it stays as it was, and the sentence is not about upkeep or an incident."""
    t = news['en']
    return not UPKEEP.search(t) and any(PQ_WORD.search(x) and not PQ_SAME.search(x) for x in re.split(r'[;:]\s', t))


def native_activity(views, checked, n=8):
    """The newest post-quantum fact of each post-quantum native chain, newest first: its newest milestone that is about post-quantum work
    (about_pq), else the day it became quantum-resistant by default on mainnet. Upkeep (fixes, wallet and node releases that change
    nothing in the signatures) is on the chain's own page only (0.7.31, P218). No ordering by commits or releases. Only dates up to the check date."""
    out = []
    for v in views:
        if v['category'] != 'native':
            continue
        m = v['prog']['last']  # the row the table and the comparison show (progress)
        if m and m['date'] <= checked and m.get('news') and about_pq(m['news']):
            d, fact = m['date'], m['news']
        elif v.get('since') and v['since'].get('date') and v['since']['date'] <= checked:
            proof = SIG.proof_only(v)
            d, fact = v['since']['date'], {'en': f"Quantum-resistant {'proofs' if proof else 'signatures'} on mainnet by default", 'zh': f"主网默认使用抗量子{'证明' if proof else '签名'}"}
        else:
            continue
        out.append({'id': v['id'], 'en': v['name'], 'zh': v['zh_name'] or v['name'], 'date': d, 'fact': fact, 'live': (v['net'] or {}).get('status') in ('ok', 'quiet')})
    out = sorted(out, key=lambda x: (x['date'], x['id']), reverse=True)
    shown = out[:n]
    return sorted(shown, key=lambda x: (x['date'], x['id']), reverse=True)


def is_major(v):
    """A chain of the page's "major chains" (ranked in the CoinGecko top 200 and needing an upgrade): the home sentence, the stage chart, llms.txt and
    the `major` field of data/chains/index.json all count this one rule."""
    return S.is_major(v)


def headline(views, checked):
    """The three figures on the home page, counted once: the website's cards and the README summaries both read them."""
    top = [v for v in views if is_major(v)]
    usable_top = sorted((v for v in top if v['stage'] >= 4), key=lambda v: v['rank'])
    use = [v for v in views if v['stage'] >= 4]
    cats = {k: sum(1 for v in views if v['category'] == k) for k in CATEGORIES}
    default = sum(1 for v in use if v['stage'] == 5)
    nm = lambda v: {'en': v['name'], 'zh': v['zh_name'] or v['name']}
    return {'checked': checked, 'top_n': TOP_N, 'top': len(top), 'usable_top': [nm(v) for v in usable_top], 'cats': cats,
            'native_first': [dict(nm(v), id=v['id'], date=v['since']['date']) for v in sorted((v for v in views if v['category'] == 'native' and v['since']),
                                                                                              key=lambda v: v['since']['date'])[:3]],
            # the home card of native chains names eight (biggest by market cap first, then the earliest on mainnet) and lists
            # them newest launch first, as every dated list on the site is
            'native_list': sorted([dict(nm(v), id=v['id'], date=v['since']['date']) for v in sorted((v for v in views if v['category'] == 'native' and v['since']),
                                                                                                    key=lambda v: (v['rank'] or 9999, v['since']['date']))[:8]],
                                  key=lambda x: x['date'], reverse=True),
            # the home card of native chains (12-03): the eight most recently active, newest first, each with its latest activity
            'native_act': native_activity(views, checked),
            'all': len(views), 'use': len(use), 'default': default, 'optin': len(use) - default, 'x': x_stats(views, checked)[0],
            # for "How the home page numbers are counted" on the method page
            'big': [dict(nm(v), stage=v['stage']) for v in sorted((v for v in top if v['rank'] <= 2), key=lambda v: v['rank'])],
            'dated': sum(1 for v in use if v['since']), 'nat_mig': sum(1 for v in views if v['mig'] and v['mig']['value'] == 'native'),
            'not_nat': [nm(v) for v in use if v['stage'] == 5 and not (v['mig'] and v['mig']['value'] == 'native')],
            # and the other way round: migration-native chains that are not on mainnet yet, so not counted as default
            'nat_extra': [nm(v) for v in views if v['stage'] != 5 and v['category'] == 'pre_mainnet' and v['mig'] and v['mig']['value'] == 'native']}


MONTHS = ('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec')
LARGEST = 15  # the list page opens with this many of the largest chains
COMPARE_TOP = 6  # /compare/ lists this many of the largest chains, with a link to each pair among them


def say_date(d, lang):
    """A day as the pages write it: 16 Dec 2026 in English, 2026-12-16 in Chinese (as "Data checked" does)."""
    y, m, dd = map(int, d.split('-'))
    return d if lang == 'zh' else f'{dd} {MONTHS[m - 1]} {y}'


def up_text(k, d, lang):
    """How often a number is read and the day it is of, as the pages say it (upText in app.js)."""
    say = {'day': ('Updated daily', '每天更新'), 'week': ('Updated weekly', '每周更新')}[k][lang == 'zh']
    return f"{say} · {d[5:] if lang == 'zh' else say_date(d, 'en')[:-5]}"


NOT_A_START = re.compile(r'not found|reported|seen live|readme|in the code|scheduled|about \d|target', re.I)


def since_day(v, r):
    """The day a signature set (one row of sig_sets) came into use on the chain, or was proposed: YYYY-MM-DD, YYYY-MM, YYYY-Qn, or None when the
    record holds none. Read from the set's own `since`, a sentence for the chain's page that also holds block heights and protocol numbers; a
    day that dates something else (the code, a README, when we saw it, a target) is not a start. A set known by its block only takes the day
    the chain's timeline gives for that block, and a chain's only default set the day the chain's own first usable date gives (P214)."""
    text = (r.get('since') or {}).get('en') or ''
    live = r['role'] not in ('proposed', 'scheduled', 'experimental')
    if not NOT_A_START.search(text) and not (live and re.search(r'\bcommit', text, re.I)):
        days = (re.findall(r'\b(20\d\d-\d\d(?:-\d\d)?)\b', text) or [f'{y}-Q{q}' for y, q in re.findall(r'\b(20\d\d) Q([1-4])\b', text)]
                or [f'{y}-{[x.lower() for x in calendar.month_name].index(m.lower()):02d}-{int(n):02d}' for n, m, y in re.findall(r'\b(\d{1,2}) (' + '|'.join(calendar.month_name[1:]) + r') (20\d\d)\b', text)])
        if days:
            return min(days)
        for n in re.findall(r'\d{1,3}(?:,\d{3})+', text) if live else ():
            at = [t['date'] for t in v['timeline'] if t.get('date') and re.search(rf'(?<![\d,]){n}(?![\d,])', t['en'])]
            if at:
                return min(at)
    if r['role'] == 'default' and sum(x['role'] in ('default', 'legacy') for x in v.get('sig_sets') or []) == 1 and v.get('since'):
        return v['since'].get('date')
    return None


def named_day(v, r):
    """For a set that is not on mainnet and has no day of its own (since_day): the earliest day the chain's timeline names it, or None. 0.7.39: the
    ML-DSA page wrote "no date found" for Tempo, whose timeline dates the code and the proposal."""
    names = re.findall(r'(?:ML|SLH|FN)-DSA(?:-[A-Z0-9]+)*|Falcon-\d+', re.sub(r'\([^()]*\)', '', r.get('params') or '')) or [r['scheme']]
    return min((t['date'] for t in v['timeline'] if t.get('date') and any(re.search(rf'(?<![\w-]){re.escape(n)}(?![\w-])', t['en']) for n in names)), default=None)


def say_since(d, lang):
    """since_day as a page writes it: 16 Dec 2026, Apr 2026, Q1 2026; 2026-12-16, 2026-04, 2026 年第一季度."""
    if len(d) == 10:
        return say_date(d, lang)
    y, m = d.split('-')
    if m[0] == 'Q':
        return f"{y} 年第{'一二三四'[int(m[1]) - 1]}季度" if lang == 'zh' else f'{m} {y}'
    return d if lang == 'zh' else f'{MONTHS[int(m) - 1]} {y}'


def join_names(names, lang):
    return ('、' if lang == 'zh' else ', ').join(names)


def flat(parts, lang='en'):
    """An answer given as lines as one text: the FAQPage's answer and llms.txt's. A line is a sentence (a string), a row of
    linked names (a list of {'name', 'sep', 'id'}: the names with their separators) or the small date line ({'small': text}).
    English lines are joined with a space, Chinese ones with nothing."""
    zh = lang == 'zh'
    one = lambda x: x if isinstance(x, str) else x['small'] if isinstance(x, dict) else ''.join(n['name'] + n['sep'] for n in x) if zh else ' '.join(n['name'] + n['sep'] for n in x)
    return ('' if zh else ' ').join(one(x) for x in parts)


def home_answer(views, head, asof, lang):
    """The home page's answer to the question people type, from the same counts as the page's headline (headline): how many
    chains let holders use post-quantum signatures on mainnet today and on what terms, which major chains do, where Bitcoin
    and Ethereum stand, and the date. Returns (question, lines): one complete sentence per line, the names of the major chains
    in a row of links of their own under the sentence that introduces them (the whole sentence would be over the text density
    limit), the date as a small line. The page shows each line in a block of its own and its FAQPage says the same words."""
    zh = lang == 'zh'
    nm = lambda x: x['zh'] if zh else x['en']
    major = sorted((v for v in views if v['rank'] is not None and v['category'] == 'needs_upgrade'), key=lambda v: v['rank'])
    usable = [v for v in major if v['stage'] >= 4]
    names = [{'name': v['zh_name'] or v['name'] if zh else v['name'], 'id': v['id']} for v in usable]
    k = len(names)
    for i, x in enumerate(names):  # the separators: "、" in Chinese, ", " and "and" in English, a full stop after the last
        x['sep'] = ('。' if i == k - 1 else '、') if zh else ('.' if i == k - 1 else ' and' if i == k - 2 else ',')
    big = [{'en': v['name'], 'zh': v['zh_name'] or v['name'], 'stage': v['stage']} for v in major[:2]]
    label = lambda st: STAGE_NAMES[lang][st]
    n, top, use, d, o = len(views), len(major), head['use'], head['default'], head['optin']
    # one sentence for Bitcoin and Ethereum when they are at the same early step (nothing live), a sentence each otherwise
    same = len(big) == 2 and big[0]['stage'] == big[1]['stage'] and big[0]['stage'] <= 2
    st = big[0]['stage']
    if zh:
        tail = (f'{nm(big[0])}、{nm(big[1])}：阶段 {st}（{label(st)}），主网未上线。' if same else
                '；'.join(f'{nm(x)}在阶段 {x["stage"]}（{label(x["stage"])}）' for x in big) + '。')
        lines = [f'需要升级的 {top} 条主流链里，{k} 条的主网能用抗量子签名：', names] if names else [f'需要升级的 {top} 条主流链里，还没有一条的主网能用抗量子签名。']
        lines += [f'不只算主流链，全部 {n} 条里是 {use} 条：{d} 条默认，{o} 条自选。']
        return '主流链里，今天有几条能用抗量子签名？', lines + [tail, {'small': f'数据截至 {asof}。'}]
    tail = (f'{nm(big[0])} and {nm(big[1])}: stage {st} ({label(st)}), nothing live on mainnet.' if same else
            '; '.join(f'{nm(x)}: stage {x["stage"]} ({label(x["stage"])})' for x in big) + '.')
    # 0.7.24 (设计走查 P0-2): the answer opens with the hero's own figure (k of the top major chains) and gives the all-chains count
    # second, so the page does not lead with two denominators
    lines = [f'Of the {top} major chains that need upgrading, {k} {"offers" if k == 1 else "offer"} post-quantum signatures on mainnet:', names] if names else \
            [f'None of the {top} major chains that need upgrading offers post-quantum signatures on mainnet.']
    lines += [f'Counting all {n} chains, {use} {"does" if use == 1 else "do"}: {d} by default, {o} opt-in.']
    return 'How many major chains offer post-quantum signatures today?', lines + [tail, {'small': f'Data as of {say_date(asof, lang)}.'}]


LINE_MAX = {'en': 90, 'zh': 40}  # the longest visible explanation line (scripts/density.py), so every line of an answer fits it


def page_answer(v, lang):
    """What a chain page opens with (scripts/answer.py): its heading and the day the chain was last checked."""
    return {'q': ANS.heading(v, lang), 'd': chain_date(v)}


def use_groups(views):
    """The list page's groups, by what a holder can do on mainnet today: stage 5 down to 0, each chain once, A to Z (not a ranking)."""
    return {s: sorted((v for v in views if v['stage'] == s), key=lambda v: (v['name'].lower(), v['id'])) for s in range(5, -1, -1)}


def list_ld(views, lang, asof, url, origin_path):
    """The list page's structured data: a CollectionPage with an unordered ItemList of every chain, each linking its page."""
    zh = lang == 'zh'
    items = [{'@type': 'ListItem', 'position': i + 1, 'name': (v['zh_name'] if zh and v['zh_name'] else v['name']), 'url': ORIGIN + origin_path + f"chains/{v['id']}/"}
             for i, v in enumerate(v for g in use_groups(views).values() for v in g)]
    return {'@context': 'https://schema.org', '@type': 'CollectionPage', 'url': url, 'inLanguage': 'zh-Hans' if zh else 'en', 'dateModified': asof,
            'mainEntity': {'@type': 'ItemList', 'itemListOrder': 'https://schema.org/ItemListUnordered', 'numberOfItems': len(items), 'itemListElement': items}}


# 0.7.27 (GEO): pages that answer, in their title and first paragraph, the questions holders type into search engines and AI
# assistants (stats/seo_questions.txt). Every number is counted from the data at build time; each list item links the chain
# page and the primary source behind it. They are text pages (rendered by renderProse) made here instead of in data/pages/,
# because their words carry the counts. The three that list chains are in the top menu under Tracker, by the short name in
# "menu" (0.7.32); the other two are not ("menu": False): the home answer, the footer, the chain pages and the questions page link them.
ANSWER_SLUGS = ('quantum-resistant-blockchains', 'ml-dsa', 'quantum-threat', 'ethereum-layer-2', 'quantum-resistant-privacy-coins', 'did-ai-break-bitcoin')
PRIVACY_COINS = 'data/privacy-coins.json'
MONTHS_LONG = ('January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December')
FIPS204_URL = 'https://csrc.nist.gov/pubs/fips/204/final'
IR8547_URL = 'https://nvlpubs.nist.gov/nistpubs/ir/2026/NIST.IR.8547.pdf'
NIST_CURVES_END = min(m['year'] for j in json.loads((ROOT / 'data/authority-deadlines.json').read_text(encoding='utf-8'))['jurisdictions'] if j['id'] == 'us-nist' for m in j['milestones'] if m['kind'] == 'disallow')  # the last year NIST's standards allow a new signature on P-256 or Ed25519
BIP360_URL = 'https://github.com/bitcoin/bips/blob/1520e170e6a3754924acaf6402bfb400a0f51c7b/bip-0360.mediawiki?plain=1#L39'


def privacy_coins():
    """The answers of the privacy-coin page (0.7.31), written by hand from primary sources."""
    return load(PRIVACY_COINS)


ADDRESS_PAGE = 'data/pages/quantum-address-check.json'
ADDRESS_CHAINS = {x['id'] for x in (load(ADDRESS_PAGE) or {}).get('chains', {}).values()}  # the chains whose addresses /quantum-address-check/ can read (0.7.41: its "chains")
def address_page(d, views, lang):
    """The address page with the site's own records written in (0.7.41): nothing about a chain's progress is typed there. Tokens in its texts:
    {evm} the EVM chains, {c} the row's own chain.
    d['adr']: what a result says about the chain of the address: name, ticker and stage."""
    by = {v['id']: v for v in views}
    # a chain taken off the list takes its rows, its questions and its answers with it; the page and the site go on (0.7.41)
    gone = {x['id'] for x in d['chains'].values() if x['id'] not in by} | {x for x in d['evm'] if x not in by}
    if gone:
        print(f'{ADDRESS_PAGE}: left out, not a listed chain: {", ".join(sorted(gone))}')
        d = {**d, 'chains': {a: x for a, x in d['chains'].items() if x['id'] in by}, 'evm': [x for x in d['evm'] if x in by]}

    def about(x):
        """Whether one row or paragraph speaks of a chain that is gone: it is the chain's own row, or a text of it asks for that chain's answer."""
        if isinstance(x, dict):
            return str(x.get('chain')) in gone or any(about(b) for b in x.values() if not isinstance(b, list))
        return isinstance(x, str) and any(m in gone for m in re.findall(r'\{[vlnw]:([a-z0-9-]+)\}', x))

    def kept(xs):
        out = [{**x, **{k: kept(b) for k, b in x.items() if isinstance(b, list)}} if isinstance(x, dict) else x for x in xs if not about(x)]
        return [x for x in out if not (isinstance(x, dict) and any(k in x and not x[k] for k in ('body', 'list')))]
    if gone:
        d = {**d, 'sections': kept([x for x in d['sections'] if not about(x['body'][0])])}  # a question goes with its answer
    name = lambda v: (v['zh_name'] or v['name']) if lang == 'zh' else v['name']
    d['adr'] = {a: {'n': name(by[x['id']]), 't': by[x['id']]['ticker'], 'id': x['id'], 's': by[x['id']]['stage'], 'r': x['rule']}
                for a, x in d['chains'].items()}
    # 0.7.41: chains with a way of their own to write an EVM address (xdc…, gno:0x…): their key follows Ethereum's rule, their rows are their own
    rule = d['chains'].get('eth', {}).get('rule', '')
    d['adr'].update({a: {'n': name(by[x]), 't': by[x]['ticker'], 'id': x, 's': by[x]['stage'], 'r': rule, 'own': 1} for a, x in d['own'].items() if x in by})
    # 0.7.56: one table, largest coin first: a row per kind of address, and how the check treats it ('how', held against address.js in tests/test_address_check.py)
    order = sorted(d['chains'].values(), key=lambda x: (by[x['id']]['rank'] is None, by[x['id']]['rank'] or 0, x['id']))
    pos, cov = {x['id']: i for i, x in enumerate(order)}, d['ui']['cov']
    ranked = lambda rs: sorted((r for r in rs if r['c'] in d['chains']), key=lambda r: pos[d['chains'][r['c']]['id']])
    mk = lambda r: (lambda v: {'t': name(v), 'chain': {'id': v['id'], 'name': name(v), 'icon': v['icon']}})(by[d['chains'][r['c']]['id']])
    tables = {
        'cov': {'cols': cov['cols'], 'group': True, 'mute': [1, 2, 3], 'cls': 'ad', 'fold': 2, 'rows': [[dict(mk(r), sub=cov['how'][d['chains'][r['c']]['how']], **{k: r[k] for k in ('id', 'many') if r.get(k)}), r['pre'], {'t': r.get('w') or cov['when'][r['when']], **({'sub': r['note']} if r.get('note') else {})},
                                               {'src': r['src']} if r.get('src') else {'t': r['as']}] for r in ranked(d['rows'])]},
        'asks': {'cols': ['Coin' if lang == 'en' else '币', 'Sent to (each name opens its own page)' if lang == 'en' else '发给谁（点名字看它自己的说明）'], 'group': True, 'mute': [1], 'cls': 'as',
                 'rows': [[mk(r), {'t': (r['t'] + ('：' if lang == 'zh' else ': ') if r.get('t') else '') + r['to'], 'by': r['src']}] for r in ranked(d['asks'])]}}
    d = {**d, 'sections': [{**s, 'body': [{'table': tables[b['rows_of']]} if 'rows_of' in b else b for b in s['body']]} for s in d['sections']]}
    # 0.7.56: the heading counted 25 chains and named 30 more under Ethereum: those looked up or read from the address, then those with the rule only
    n_rule = sum(1 for x in order if x['how'] == 'rule')
    word = {'{chains}': str(len(order) - n_rule + len(d['evm_asked']) + len(d['evm_untracked'])), '{rules}': str(n_rule + len(d['evm']) - len(d['evm_asked'])), '{evm}': ('、' if lang == 'zh' else ', ').join(name(by[x]) for x in d['evm']), '{evm-rule}': ('、' if lang == 'zh' else ', ').join(name(by[x]) for x in d['evm'] if x not in d['evm_asked'])}

    def walk(x, at=None):
        if isinstance(x, dict):
            c = by.get(x['chain']) if isinstance(x.get('chain'), str) else None
            y = {a: walk(b, c or at) for a, b in x.items()}
            if c:
                y['chain'] = {'id': c['id'], 'name': name(c), 'icon': c['icon'], 'own': True}
            return y
        if isinstance(x, list):
            return [walk(b, at) for b in x]
        if not isinstance(x, str) or '{' not in x:
            return x
        for a, b in word.items():
            x = x.replace(a, b)
        return x.replace('{c}', name(at)) if at else x
    return {a: (walk(b) if a in ('sections', 'lede') else b.replace('{evm}', word['{evm}']) if isinstance(b, str) else b) for a, b in {**d, 'ui': {**d['ui'], 'evm': d['ui']['evm'].replace('{evm}', word['{evm}'])}}.items() if a not in ('chains', 'evm', 'evm_asked', 'evm_untracked', 'own', 'rows', 'asks')}


def ml_dsa_link(v):
    """Whether a chain page offers the ML-DSA list. Not where holders already sign with another post-quantum scheme on mainnet and
    ML-DSA is only tried or proposed (0.7.41: QRL signs with XMSS, and "Blockchains using ML-DSA signatures" read as if it did not)."""
    return 'mldsa' in v['fam'] and (v['stage'] < 4 or any('ML-DSA' in r['scheme'] and r['role'] in ('default', 'selectable', 'legacy') for r in v.get('sig_sets') or []) or any('Dilithium' in r['scheme'] for r in v.get('sig_sets') or []))


def chain_answer_links(v):
    """What a chain page adds for the answer pages: the ones that list it (every chain is on the list page's count; ML-DSA chains
    on the ML-DSA page; chains with an exposed-key figure on the threat page; Ethereum on the layer 2 page; privacy coins on theirs)."""
    return (['quantum-address-check'] if v['id'] in ADDRESS_CHAINS else []) + ['quantum-resistant-blockchains'] + (['ml-dsa'] if ml_dsa_link(v) else []) + (['quantum-threat'] if (v.get('expo') or {}).get('figure') else []) + \
        (['ethereum-layer-2'] if v['id'] == 'ethereum' else []) + (['did-ai-break-bitcoin'] if v['id'] in AI_CHAINS else []) + \
        (['quantum-resistant-privacy-coins'] if v['id'] in {c['id'] for c in privacy_coins()['coins']} else [])


# /ethereum-layer-2/: what each network has published about post-quantum signatures, read at its own address on LAYER2_CHECKED.
# A line changes only after that page is read again. A network with its own chain page is not typed here: its answer, reason and
# stage come from the data (LAYER2_CHAINS).
LAYER2_CHECKED = '2026-12-30'
LAYER2_CHAINS = ('starknet', 'mantle', 'polygon', 'x-layer', 'aztec')
ARB_PQ = 'https://blog.arbitrum.io/post-quantum-roadmap-2027/'
BASE_PQ = 'https://www.base.org/blog/post-quantum-roadmap'
BASE_GROUP = 'https://www.base.org/blog/post-quantum-working-group'
OP_PQ = 'https://www.optimism.io/blog/accelerating-the-post-quantum-roadmap-for-op-stack-chains'
OP_PQ_FIRST = 'https://www.optimism.io/blog/a-post-quantum-roadmap-for-the-superchain'
ZKSYNC_PQ = 'https://www.zksync.io/blog/beyond-bn254-airbender-prime'
ZKSYNC_LIVE = 'https://www.zksync.io/blog/post-quantum-proofs-live-mainnet'
LINEA_PQ = 'https://linea.build/blog/linea-mainnet-pqai-2027-roadmap'
SCROLL_DOC = 'https://docs.scroll.io/en/technology/chain/accounts/'
ETH_ORG_PQ = 'https://ethereum.org/roadmap/security/quantum-resistance/'


TOPIC_GROUPS = (('coins', {'en': 'Coins and chains', 'zh': '币和链'}), ('threat', {'en': 'The quantum threat', 'zh': '量子威胁'}), ('algos', {'en': 'Signature schemes', 'zh': '签名算法'}))


def answer_rows(rows, tail=None):
    """An answer that is really several cases (0.7.61): one line a case, its name first, instead of one paragraph the reader takes apart. rows: [((en, zh) name,
    (en, zh) words)]; tail: a last sentence of its own. Gives the same words as one text for the structured data and the descriptions (`lede`), and as rows for the
    page (`lede_rows`)."""
    rows = [*rows, *([((), tail)] if tail else [])]
    said = lambda k: ('' if k else ' ').join((f"{n[k]}{'：' if k else ': '}" if n else '') + t[k] + ('。' if k else '.') for n, t in rows)
    return {'lede': {'en': said(0), 'zh': said(1)}, 'lede_rows': case_rows(rows)}


def case_rows(rows):
    return [{**({'n': {'en': n[0], 'zh': n[1]}} if n else {}), 't': {'en': t[0], 'zh': t[1]}} for n, t in rows]


def topics_page(pages, views):
    """/topics/ (0.7.56): every answer page as one card (0.7.60): its cover, its kind, its question, the answer in one sentence (or in three short lines, case_rows()), the day it was last
    checked. A page joins by carrying `topic`: (group, the sentence, the day), and a cover in scripts/covers.py, whose order the cards take; it then
    stays out of the top menu and gets a link back here (tests/test_topics.py)."""
    site, kinds = ORIGIN + PUBLIC_BASE, dict(TOPIC_GROUPS)
    got = sorted((p for p in pages if p.get('topic')), key=lambda p: list(CV.COVERS).index(p['slug']))
    if len(got) != len(CV.COVERS):
        sys.exit(f"topics: covers without a page: {sorted(set(CV.COVERS) - {p['slug'] for p in got})}")
    return {
        'slug': 'topics', 'group': 'research', 'foot': 'data', 'menu': {'en': 'Topics', 'zh': '专题'}, 'nav': {'en': 'Topics', 'zh': '专题'},
        'title': {'en': 'Topics: questions about quantum computers and crypto', 'zh': '专题：量子计算机和加密货币的常见疑问'},
        'desc': {'en': 'Which coins are quantum resistant, what a quantum computer threatens and which chains use ML-DSA: one sentence each, with a page of sources behind it.',
                 'zh': '哪些币抗量子、量子计算机威胁什么、哪些链用 ML-DSA：每个问题一句话答案，点进去看名单、日期和出处。'},
        'sections': [{'id': 'all', 'body': [{'topics': [
            {'href': f"{site}{p['slug']}/", 'k': kinds[p['topic'][0]], 'q': p['qa']['q'], 'a': p['topic'][1], 'd': {'en': f"Checked {say_date(p['topic'][2], 'en')}", 'zh': f"核对于 {p['topic'][2]}"},
             'cover': p['cover']} for p in got]}]}],
        'sf': {'n': len(got), 'u': sum(1 for v in views if v['stage'] >= 4)},
    }


def layer2_page(views):
    """The answer page for Ethereum layer 2s: one answer for all of them, then what each has said itself."""
    site = ORIGIN + PUBLIC_BASE
    by = {v['id']: v for v in views}
    if by['ethereum']['stage'] >= 4:
        sys.exit('answer page ethereum-layer-2: its answer says Ethereum mainnet takes no post-quantum signature; rewrite it')
    a = lambda href, en, zh=None: {'href': href, 'text': {'en': en, 'zh': zh or en}}
    item = lambda en, zh, *src: {'text': {'en': en, 'zh': zh}, 'src': list(src)}
    # a line about one network starts with its mark; a network without a page here has it under "networks" in data/icons.json
    def of(x, v=None):
        nid = v['id'] if v else 'l2-' + re.match(r'[A-Za-z]+', x['text']['en'])[0].lower()
        if not (ICONS / f'{nid}.png').exists():
            sys.exit(f'answer page ethereum-layer-2: no mark for {nid}; add it to "networks" in data/icons.json and run scripts/icons.py')
        return {**x, 'chain': {'id': nid, 'name': v['name'] if v else x['text']['en'], 'icon': True}}

    def chain_row(v):
        """A network with a page here (0.7.61: a row; it was a sentence with everything in it): its stage, what its mainnet signs with, and the rest of its signature line."""
        now = {x for k in ('default', 'also', 'legacy', 'classic', 'validators') for x in SGL.LABEL[k]}
        plain, l1 = {x for k in ('default', 'classic') for x in SGL.LABEL[k]}, v['id'] == 'polygon'  # it settles nothing on Ethereum but checkpoints: its own page says so

        def cell(lang, here):
            c, e = ('：', '；') if lang == 'zh' else (': ', '; ')
            # none of these networks has it on mainnet, which the page says once above the list: not again in every line
            # nor the NIST category, which the chain's own page gives (0.7.56)
            t = e.join(val if k in plain else f'{k}{c}{val}' for k, val in v['sigi'][lang] if (k in now) == here and k not in SGL.LABEL['pq_not_live'])
            return re.sub(r'(?<=[A-Za-z0-9])和 ', ' 和 ', re.sub(r'（NIST 第 [\d、]+ 类）| \(NIST categor(?:y|ies) [\d, and]+\)', '', t)) or '—'
        two = lambda f: {lang: f(lang) for lang in ('en', 'zh')}
        return [{'t': {'en': v['name'], 'zh': v['zh_name'] or v['name']}, 'chain': {'id': v['id'], 'name': v['name'], 'icon': v['icon']}, **({'sub': {'en': 'not an L2', 'zh': '不是 layer 2'}} if l1 else {})},
                {'en': f"Stage {v['stage']}, {STAGE_NAMES['en'][v['stage']].lower()}", 'zh': f"阶段 {v['stage']}，{STAGE_NAMES['zh'][v['stage']]}"}, two(lambda k: cell(k, True)), two(lambda k: cell(k, False))]
    def net(n, en, zh, plan, *src):
        return [{'t': {'en': n, 'zh': n}, 'chain': dict(of({'text': {'en': n}})['chain'], own=False)}, {'en': en, 'zh': zh}, {'en': plan[0], 'zh': plan[1]}, {'src': list(src)}]
    def part(n, what, far, *src, name=None):  # one part of a network that must change besides the accounts
        who, what, far = name or (n, n), {'en': what[0], 'zh': what[1]}, {'en': far[0], 'zh': far[1]}
        return [{'t': {'en': who[0], 'zh': who[1]}, 'chain': dict(of({'text': {'en': n}})['chain'], own=False)}, what, far, {'src': list(src)}]
    can = by.get('starknet', {}).get('stage', 0) >= 4  # the one layer 2 here with post-quantum signatures on mainnet
    can_l, old_l, aim_l, base_aim = ('Opt in today', '现在能自己选用'), ('Still classical signatures', '还是传统签名'), ('Earliest target', '最早的目标日'), ('Base, the first quarter of 2027', 'Base，2027 年第一季度')
    return {
        'slug': 'ethereum-layer-2', 'group': 'research', 'foot': 'data', 'menu': False,
        'topic': ('coins', case_rows([*([(can_l, ('Starknet', 'Starknet'))] if can else []), (old_l, ('Arbitrum, Base and four others', 'Arbitrum、Base 等六条')), (aim_l, base_aim)]), LAYER2_CHECKED),
        'checked': {'en': f"Checked {say_date(LAYER2_CHECKED, 'en')}", 'zh': f'核对于 {LAYER2_CHECKED}'},
        'checked_def': {'en': "Each network's own posts and documents, linked below.", 'zh': '下面链接的各项目自己的文章和文档。'},
        'nav': {'en': 'Ethereum layer 2s and quantum resistance', 'zh': '以太坊 layer 2 的抗量子进度'},
        'title': {'en': 'Ethereum layer 2 quantum resistance: Arbitrum, Base, Optimism and others',
                  'zh': '以太坊 layer 2 的抗量子进度：Arbitrum、Base、Optimism 等'},
        'desc': {'en': 'What Arbitrum, Base, Optimism, ZKsync, Linea, Scroll and other Ethereum layer 2s have said about post-quantum signatures, dated and sourced.',
                 'zh': 'Arbitrum、Base、Optimism、ZKsync、Linea、Scroll 等以太坊 layer 2 对抗量子签名说过什么，写明日期和出处。'},
        **answer_rows([*([(can_l, ('Starknet', 'Starknet'))] if can else []),
                       (old_l, ('ordinary accounts on Arbitrum, Base, Optimism, ZKsync, Linea and Scroll; they sign with ECDSA, as Ethereum does', 'Arbitrum、Base、Optimism、ZKsync、Linea、Scroll 的普通账户，和以太坊一样用 ECDSA')),
                       (aim_l, base_aim)]),
        'sections': [
            {'id': 'networks', 'h': {'en': 'What each layer 2 has said', 'zh': '各条 layer 2 自己说过什么'},
             'tl': {'en': 'Plans, none decided.', 'zh': '都还是打算，没有定下来。'},
             'body': [{'table': {'cols': [{'en': 'Network', 'zh': '链'}, {'en': 'Target', 'zh': '目标日期'}, {'en': 'Notes', 'zh': '前提和备注'}, {'en': 'Source', 'zh': '出处'}], 'rows': [
                 net('Arbitrum', '2027: Offchain Labs finishes its own part', '2027 年：Offchain Labs 做完自己那部分', ('Needs Arbitrum DAO approval', '要等 Arbitrum DAO 批准'), a(ARB_PQ, '17 December 2026', '2026-12-17')),
                 net('Base', 'First quarter of 2027: post-quantum signatures and account migration; first half: the whole stack', '2027 年第一季度：抗量子签名和账户迁移；上半年：整个协议栈', ('Targets, not commitments', '是目标，不是承诺'), a(BASE_PQ, '4 December 2026', '2026-12-04')),
                 net('Optimism', 'OP Labs’ targets: native post-quantum accounts on OP Stack chains in 2027, wallets moved by 2029', 'OP Labs 的目标：OP Stack 链 2027 年原生支持抗量子账户，钱包 2029 年迁完', ('Governance approval; Ethereum must upgrade first', '要等治理批准，也要等以太坊先升级'), a(OP_PQ, '16 December 2026', '2026-12-16'), a(OP_PQ_FIRST, 'January 2026', '2026 年 1 月')),
                 net('ZKsync', 'No date', '没给日期', ('Depends on Ethereum’s roadmap', '要看以太坊的路线图'), a(ZKSYNC_LIVE, '23 December 2026', '2026-12-23'), a(ZKSYNC_PQ, '8 December', '12-08')),
                 net('Linea', 'No date', '没给日期', ('Waits for Ethereum’s standards', '等以太坊的标准定稿'), a(LINEA_PQ, '17 December 2026', '2026-12-17')),
                 net('Scroll', 'No date', '没给日期', ('Same account types as Ethereum; no statement found on its blog or forum (25 December 2026)', '账户类型和以太坊一样；博客和论坛上没找到表态（2026-12-25 查）'), a('https://scroll.io/blog', 'blog', '博客'), a('https://forum.scroll.io/', 'forum', '论坛'), a(SCROLL_DOC, 'account types', '账户类型'))]}},
                 {'list': [
                     item('Arbitrum: an existing account would register a post-quantum key and keep its address.', 'Arbitrum：现有账户登记一把抗量子密钥，地址不变。', a(ARB_PQ, 'source', '出处')),
                     item('Base: a working group of 33 founding members, Coinbase, Ledger and Uniswap among them, announced on 17 December, starts in January.', 'Base：12-17 宣布的工作组 2027 年 1 月开始，33 个创始成员，包括 Coinbase、Ledger 和 Uniswap。', a(BASE_GROUP, 'source', '出处'))]}]},
            {'id': 'tracked', 'h': {'en': 'Related networks we track', 'zh': '本站也收录的相关网络'},
             'body': [{'table': {'cols': [{'en': 'Network', 'zh': '链'}, {'en': 'How far', 'zh': '走到哪一步'}, {'en': 'Signs with now', 'zh': '现在的签名'}, {'en': 'Optional or proposed', 'zh': '可选或提案'}],
                                 'rows': [chain_row(by[c]) for c in LAYER2_CHAINS if c in by]}}]},
            {'id': 'differs', 'h': {'en': 'Where the risk differs from Ethereum', 'zh': '风险和以太坊不同的地方'},
             'tl': {'en': 'The table gives each project’s own account.', 'zh': '表里都是各项目自己的说法。'},
             'body': [{'list': [
                 item('ethereum.org: switching your account protects what that account controls; apps, bridges and layer 2 networks have their own security and will update it separately.',
                      '以太坊官网：换掉账户的签名，只保护这个账户控制的东西；应用、跨链桥和 layer 2 网络各管各的，要另外升级。',
                      a(ETH_ORG_PQ, 'source', '出处'))]},
                      {'table': {'group': True, 'cols': [{'en': 'Who', 'zh': '谁'}, {'en': 'Part to change', 'zh': '要另外换的'}, {'en': 'How far', 'zh': '到哪一步'}, {'en': 'Source', 'zh': '出处'}], 'rows': [
                          part('Arbitrum', ('Security Council multisig', 'Security Council 多签'), ('Work on post-quantum signing is under way', '改用抗量子签名的工作已经开始'), a(ARB_PQ, '17 December 2026', '2026-12-17')),
                          part('Arbitrum', ('BoLD fraud proofs', '欺诈证明 BoLD'), ('Already built mostly on hash functions', '主要基于哈希函数'), a(ARB_PQ, '17 December 2026', '2026-12-17')),
                          part('Base', ('Multisigs, proving and bridges', '多签、证明系统、跨链桥'), ('Target for signing and bridge verification: first half of 2027', '签名操作和跨链桥验证：目标 2027 年上半年'), a(BASE_PQ, '4 December 2026', '2026-12-04')),
                          part('Optimism', ('Sequencer block signing and batch submission', '排序器出块签名、批次提交'), ('To move to hash-based signatures; the Ethereum contracts they rely on must migrate too', '要改用哈希签名；依赖的以太坊合约也要迁移'), a(OP_PQ, '16 December 2026', '2026-12-16'), name=('OP Stack chains', 'OP Stack 链')),
                          part('ZKsync', ('Settlement proofs, not users’ signatures', '结算证明，不是用户的签名'), ('ZKsync Era now checks a hash-based proof on mainnet for every batch, beside the BN254 one; the external audit is still to come', 'ZKsync Era 每结算一批，主网除了 BN254 证明，还多验一份纯哈希证明；外部审计还没完成'), a(ZKSYNC_LIVE, '23 December 2026', '2026-12-23')),
                          part('Linea', ('Final proof, also on BN254', '最终证明，同样用 BN254'), ('BLS12-381, another elliptic curve, planned for February 2027; hash-based proofs once Ethereum supports them', '计划 2027 年 2 月换成另一条椭圆曲线 BLS12-381；等以太坊支持后改用哈希证明'), a(LINEA_PQ, '17 December 2026', '2026-12-17'))]}}]},
            {'id': 'what-to-do', 'h': {'en': 'What the projects and researchers say to users', 'zh': '项目方和研究员对用户怎么说'},
             'body': [{'list': [
                 item('Arbitrum, Base, OP Labs, ZKsync and Linea each write that users need to do nothing today.',
                      'Arbitrum、Base、OP Labs、ZKsync、Linea 都写明：用户今天不需要做任何事。', *({**a(u, n, n), 'on': True} for u, n in ((ARB_PQ, 'Arbitrum'), (BASE_PQ, 'Base'), (OP_PQ, 'OP Labs'), (ZKSYNC_PQ, 'ZKsync'), (LINEA_PQ, 'Linea')))),
                 item('OP Labs makes one exception: large wallets should use “bunker mode”, which it does not explain.', 'OP Labs 说大额钱包是例外，要用「bunker mode」，但没解释那是什么。', a(OP_PQ, 'source', '出处')),
                 item('ethereum.org: “Never share your recovery phrase with anyone who says they can make your wallet quantum-safe. That is a scam.”',
                      '以太坊官网提醒：任何人说能让你的钱包抗量子、向你要助记词，都是骗局。', a(ETH_ORG_PQ, 'source', '出处'))]},
                      {'p': {'en': 'A record of published statements; not a security rating, not investment advice.', 'zh': '这里只记录公开发表的说法；不是安全评级，也不是投资建议。'}},
                      {'links': [{'href': site + 'chains/ethereum/', 'text': {lang: ANS.question(dict(by['ethereum'], ticker=''), lang) for lang in ('en', 'zh')}},
                                 {'href': site + 'quantum-resistant-blockchains/', 'text': {'en': 'Which cryptocurrencies are quantum resistant?', 'zh': '抗量子币和区块链有哪些？'}}]}]},
        ],
        'qa': {'q': {'en': 'Where do Ethereum layer 2s stand on quantum resistance?', 'zh': '以太坊 layer 2 的抗量子走到哪一步？'}, 'ids': []},
        'sf': {'n': len(CV.L2_AT), 's': can},  # the networks of the table above (covers.py layers() stops the build when they differ), and whether Starknet is live
    }


# /did-ai-break-bitcoin/ (0.7.34): what was disclosed in December 2026 about elliptic curves, each statement read at its own address
# on AI_CHECKED. A line changes only after that page is read again.
AI_CHECKED = '2026-12-31'
AI_CHAINS = ('bitcoin', 'ethereum', 'monero', 'zcash', 'firo')
AI_US = 'https://www.whitehouse.gov/wp-content/uploads/2026/12/Encryption-Statement.pdf'
AI_US2 = 'https://www.nist.gov/news-events/news/2026/12/usg-follow-joint-statement-post-quantum-cryptography'
AI_NIST = 'https://www.nist.gov/pqc/nist-statement-implications-recent-research-cryptographic-security'
AI_LABS = 'https://www.anthropic.com/news/joint-statement-cryptography'
AI_LABS2 = 'https://openai.com/index/joint-statement-recent-advances-cryptography/'
AI_BN254 = 'https://blog.ethereum.org/2026/12/06/bn254-security-warning'
AI_ETH = 'https://ethereum.org/roadmap/security/ai-resilience/'
AI_PAPER1, AI_PAPER2 = 'https://hexagonmath.org/abs/2612.02490', 'https://hexagonmath.org/abs/2612.03048'


def ai_page(views):
    """The answer page for the question of December 2026: did AI break Bitcoin's signatures?"""
    site = ORIGIN + PUBLIC_BASE
    by = {v['id']: v for v in views}
    a = lambda href, en='source', zh='出处': {'href': href, 'text': {'en': en, 'zh': zh}}
    item = lambda en, zh, *src: {'text': {'en': en, 'zh': zh}, 'src': list(src)} if src else {'en': en, 'zh': zh}

    two = lambda x: {'en': x[0], 'zh': x[1]}

    def said(day, who, what, *src):
        return [{'en': say_date(day, 'en'), 'zh': day}, dict({'t': two(who)}, src=list(src)), two(what)]

    def of(cid, what, where, href):
        v = by[cid]
        return [{'t': {'en': v['name'], 'zh': v['zh_name'] or v['name']}, 'chain': {'id': cid, 'name': v['name'], 'icon': v['icon']}}, two(what), two(where), {'src': [dict(a(href), text=source_kind(href))]}]
    return {
        'slug': 'did-ai-break-bitcoin', 'group': 'research', 'foot': 'data', 'menu': False,
        'topic': ('threat', {'en': 'No published method can break them.', 'zh': '目前没有公开的方法能破解。'}, AI_CHECKED),
        'checked': {'en': f"Checked {say_date(AI_CHECKED, 'en')}", 'zh': f'核对于 {AI_CHECKED}'},
        'checked_def': {'en': 'Each statement was read at the address linked beside it.', 'zh': '每条说法都在旁边链接的原文读过。'},
        'nav': {'en': "Did AI break Bitcoin's signatures?", 'zh': 'AI 攻破比特币的签名了吗？'},
        'title': {'en': "Did AI break Bitcoin's signatures? What was disclosed in December 2026", 'zh': 'AI 攻破比特币的签名了吗？2026 年 12 月公布了什么'},
        'desc': {'en': 'No published method breaks the curve behind Bitcoin and Ethereum signatures. What AI labs and governments said in December 2026, with sources.',
                 'zh': '目前没有公开的方法能破解比特币和以太坊签名用的曲线。AI 公司和政府在 2026 年 12 月说了什么，逐条附出处。'},
        'lede': {'en': f"No published method can break them, as of {say_date(AI_CHECKED, 'en')}. "
                       'Two AI labs found weaknesses in some cryptography but published no method. For sensitive information, the US advises moving quickly off curves like P-256; Bitcoin’s is of that kind, but not named.',
                 'zh': f'目前没有公开的方法能破解（截至 {AI_CHECKED}）。'
                       '两家 AI 公司在部分算法里找到弱点，没公开方法。美国建议保护敏感信息时尽快换掉 P-256 这类曲线；比特币用的属于这类，但没点名。'},
        'sections': [
            {'id': 'disclosed', 'h': {'en': 'What was disclosed', 'zh': '公布了什么'},
             'tl': {'en': 'Only the second preprint, of 16 December, names Bitcoin’s curve, secp256k1.', 'zh': '只有 12 月 16 日的第二篇预印本点名了比特币用的曲线 secp256k1。'},
             'body': [{'table': {'cols': [{'en': 'Date', 'zh': '日期'}, {'en': 'Who', 'zh': '谁'}, {'en': 'What they said', 'zh': '说了什么'}], 'rows': [
                 said('2026-12-02', ('US government (ONCD, NSA, CISA)', '美国政府（ONCD、NSA、CISA）'), ('AI companies’ discoveries affect some cryptography in use. No immediate, widespread threat; upgrade quickly.', 'AI 公司的发现影响部分现用的密码学算法。目前没有即时、大范围的威胁，要求尽快升级。'), a(AI_US)),
                 said('2026-12-02', ('UK (NCSC)', '英国（NCSC）'), ('Organisations should move to post-quantum cryptography promptly.', '各机构要尽快换成抗量子密码。'), a('https://www.ncsc.gov.uk/news/ncsc-advises-urgent-action-on-migration-to-post-quantum-cryptography')),
                 said('2026-12-03', ('Germany (BSI)', '德国（BSI）'), ('The same, and no immediate, large-scale danger. Timelines may shorten a lot if AI makes further major progress.', '同样要求尽快换；目前没有即时、大范围的危险。AI 再有重大进展，时间表可能大幅提前。'), a('https://www.bsi.bund.de/DE/Service-Navi/Presse/Pressemitteilungen/Presse2026/261203_Umstieg_quantensichere_Kryptografie.html', 'source, in German', '出处，德文')),
                 said('2026-12-03', ('NIST', 'NIST'), ('It keeps its confidence in its post-quantum standards; a tighter timetable for retiring quantum-vulnerable cryptography comes soon.', '对自己的抗量子标准仍有信心；很快为易受量子攻击的算法公布更紧的停用时间表。'), a(AI_NIST)),
                 said('2026-12-05', ('OpenAI and Anthropic', 'OpenAI 和 Anthropic'), ('Each found weaknesses in the mathematics, with unreleased models. NIST’s post-quantum standards are not touched; no immediate threat to the public.', '各自用未发布的模型，在数学本身找到弱点。不影响 NIST 的抗量子标准，对公众没有即时威胁。'), a(AI_LABS, 'Anthropic', 'Anthropic'), a(AI_LABS2, 'OpenAI', 'OpenAI')),
                 said('2026-12-06', ('Ethereum Foundation researchers', '以太坊基金会研究员'), ('Treat BN254, a curve used by some proof systems and by Tornado Cash, as insecure even without a quantum computer. Ordinary wallets are not affected.', 'BN254 应当视为已经不可靠，没有量子计算机也一样；它用在部分证明系统和 Tornado Cash 里。普通钱包不受影响。'), a(AI_BN254)),
                 said('2026-12-15', ('Two preprints, 15 and 16 December', '两篇预印本，12-15 和 12-16'), ('A faster method in theory. Mostly AI-generated text that no person has checked. The second names secp256k1: impractical for it at present.', '理论上更快的解法。文字主要由 AI 生成，没有人核验过。第二篇点名 secp256k1：目前不实用。'), a(AI_PAPER1, 'first', '第一篇'), a(AI_PAPER2, 'second', '第二篇')),
                 said('2026-12-30', ('US government (five agencies, NIST among them)', '美国政府（五个部门，含 NIST）'), ('For sensitive information, move quickly off curves such as P-256 and Ed25519. NIST’s new dates: curves smaller than 384 bits are deprecated now and disallowed in its standards after 2027.', '保护敏感信息，要尽快换掉 P-256、Ed25519 这类曲线。NIST 的新日期：小于 384 位的曲线现在起弃用，2027 年后它的标准不许用。'), a(AI_US2, 'statement', '声明'), a(NIST_DATES, 'NIST’s dates', 'NIST 时间表'))]}}]},
            {'id': 'bitcoin', 'h': {'en': 'Does it reach Bitcoin and Ethereum signatures?', 'zh': '会影响比特币和以太坊的签名吗？'},
             'body': [{'list': [
                 item('No official statement on this page names secp256k1, the curve of Bitcoin and Ethereum. The US list of 30 December: prime-field curves except P-384 and P-521, and Ed25519. NIST rates secp256k1 at 128 bits, the same as P-256.', '这一页引用的官方声明，都没有点名比特币和以太坊用的 secp256k1。美国 12-30 列的是 P-384、P-521 以外的素数域曲线，和 Ed25519。NIST 写 secp256k1 强度 128 位，和 P-256 一样。', a(AI_US2), a(site + 'official/#coins', 'What NIST says of it', 'NIST 怎么写它')),
                 item('ethereum.org, updated 13 December: no publicly known AI technique can break the signatures that protect Ethereum accounts; holders need to do nothing.', '以太坊官网（12-13 更新）：没有公开的 AI 技术能破解保护以太坊账户的签名，持币人不需要做什么。', a(AI_ETH)),
                 item('On the Bitcoin developers’ forum, one cryptographer wants secp256k1 retired first, and also writes that nobody outside knows how bad the attack is.', '比特币开发者论坛上，一位密码学家主张先尽快弃用 secp256k1，同时写明外界并不知道攻击有多严重。', a('https://delvingbitcoin.org/t/why-bitcoin-needs-to-move-off-secp256k1-quickly/3588'))]}]},
            {'id': 'chains', 'h': {'en': 'What chains are doing about it', 'zh': '各条链在做什么'},
             'tl': {'en': 'All of these are drafts, discussions or plans. A larger elliptic curve is not post-quantum: a large enough quantum computer would break it too.',
                    'zh': '下面都还是草案、讨论或计划。换成更大的椭圆曲线不等于抗量子：足够大的量子计算机同样能破解。'},
             'body': [{'table': {'cols': [{'en': 'Chain', 'zh': '链'}, {'en': 'What is on the table', 'zh': '在做什么'}, {'en': 'How far', 'zh': '到哪一步'}, {'en': 'Source', 'zh': '出处'}], 'rows': [
                 of('bitcoin', ('Waystone, from ten developers: an output that takes a P-521 signature, the hash-based SHRINCS, or both', '十位开发者提出 Waystone：新的输出类型，可用 P-521 签名、哈希签名 SHRINCS，或两者一起'), ('A design, not adopted', '设计稿，没有被采纳'), 'https://delvingbitcoin.org/t/waystone-bitcoin-cryptography-upgrade-proposal/3789'),
                 of('zcash', ('Freeze the shielded pools if an attack on their curves becomes imminent', '对所用曲线的攻击迫近时，冻结屏蔽池'), ('A draft held in reserve; no pool is frozen today', '备用草案，今天没有冻结任何池'), 'https://github.com/zcash/zips/pull/1540'),
                 of('monero', ('384-bit curves in the next hard fork', '下一次硬分叉改用 384 位曲线'), ('Under discussion', '研究人员在讨论，没有决定'), 'https://github.com/monero-project/research-lab/issues/170'),
                 of('firo', ('A move to P-384; post-quantum transparent addresses separately', '换成 P-384；抗量子的透明地址另外做'), ('P-384: planned by the end of March 2027', 'P-384：计划 2027 年第一季度末前'), 'https://forum.firo.org/t/post-quantum-and-ecc-updates-requiring-community-feedback/4597')]}}]},
            {'id': 'what-to-do', 'h': {'en': 'What the projects and researchers say to users', 'zh': '项目方和研究员对用户怎么说'},
             'body': [{'list': [
                 item('Bitcoin, Ethereum: there is no post-quantum signature to move to on mainnet yet, and no official advice to move coins.', '比特币、以太坊：主网上还没有可以换过去的抗量子签名，也没有官方建议转移币。'),
                 item('Tornado Cash users: the Ethereum Foundation’s researchers recommend withdrawing calmly.', 'Tornado Cash 用户：以太坊基金会研究员建议从容取出。', a(AI_BN254)),
                 item('Post-quantum signatures do not rest on elliptic curves. The two labs write that the new standards do not share these weaknesses.', '抗量子签名不依赖椭圆曲线。两家公司写明，新标准没有这些弱点。', a(AI_LABS))]},
                      {'p': {'en': 'A record of published statements; not a security rating, not investment advice.', 'zh': '这里只记录公开发表的说法；不是安全评级，也不是投资建议。'}},
                      {'links': [{'href': site + 'quantum-resistant-blockchains/', 'text': {'en': 'Which cryptocurrencies are quantum resistant?', 'zh': '抗量子币和区块链有哪些？'}},
                                 {'href': site + 'quantum-threat/', 'text': {'en': 'What a quantum computer threatens', 'zh': '量子计算机威胁的是什么'}},
                                 {'href': site + 'official/', 'text': {'en': 'Every government deadline', 'zh': '全部政府期限'}}]}]},
        ],
        'qa': {'q': {'en': "Did AI break Bitcoin's signatures?", 'zh': 'AI 攻破比特币的签名了吗？'}, 'ids': []},
        'sf': {},
    }


def answer_pages(views, head, asof, gov=None):
    """The answer pages' text documents (the data/pages schema, plus 'qa': the question and the ids of the chains listed,
    for their structured data, and 'sf' / 'sf_ids': the facts of their share image and text)."""
    site = ORIGIN + PUBLIC_BASE
    chain_u = lambda v: f"{site}chains/{v['id']}/"
    nm = lambda v: {'en': v['name'], 'zh': v['zh_name'] or v['name']}
    y, m = int(asof[:4]), int(asof[5:7])
    month = {'en': f'{MONTHS[m - 1]} {y}', 'zh': f'{y} 年 {m} 月'}
    stage_l = lambda s: {'en': f'stage {s}, {STAGE_NAMES["en"][s]}', 'zh': f'阶段 {s}（{STAGE_NAMES["zh"][s]}）'}
    # a link to a chain page says what is behind it: the question that page answers
    # a list item about one chain starts with that chain's mark (0.7.31)
    mark = lambda v: {'id': v['id'], 'name': v['name'], 'icon': v['icon']}
    chain_l = lambda v: {'href': chain_u(v), 'mark': mark(v), 'text': {lang: ANS.question(dict(v, ticker=''), lang) for lang in ('en', 'zh')}}
    total, use, dflt, optin = len(views), head['use'], head['default'], head['optin']
    major = sorted((v for v in views if is_major(v)), key=lambda v: v['rank'])
    major_use = [v for v in major if v['stage'] >= 4]
    big = major[:2]
    checked_def = {'en': 'The newest review in the data. Each chain page shows the day its own sources were last checked.',
                   'zh': '数据里最近一次核对。每条链的页面写着它自己的出处最近核对的日期。'}
    # 0.7.56: a page's day is the newest review among what it lists, not the day of the site's data
    note_of = lambda d: {'en': f"Checked {say_date(d, 'en')}", 'zh': f'核对于 {d}'}
    day_of = lambda vs, *more: max([v['reviewed'] for v in vs if v.get('reviewed')] + [d for d in more if d])
    not_rating = {'en': 'A record of what is live and sourced; not a security rating, not investment advice.',
                  'zh': '这里只记录已上线、有出处的内容；不是安全评级，也不是投资建议。'}
    join = lambda xs, lang: ('、' if lang == 'zh' else ', ').join(xs) if lang == 'zh' or len(xs) < 3 else ', '.join(xs[:-1]) + ' and ' + xs[-1]
    pages = []

    # 1. which cryptocurrencies are quantum resistant / quantum resistant blockchain list / 抗量子 区块链 有哪些
    by_name = lambda vs: sorted(vs, key=lambda v: (v['name'].lower(), v['id']))
    d5, d4 = by_name(v for v in views if v['stage'] == 5), by_name(v for v in views if v['stage'] == 4)
    # 0.7.30: the opt-in chains (Partly, on their own pages) in two lists: with a wallet or command a holder can use, or on mainnet with none confirmed
    d4_use, d4_no = [v for v in d4 if ANS.has_tool(v.get('tool'))], [v for v in d4 if not ANS.has_tool(v.get('tool'))]
    # 0.7.31 (P215): a coin is a card (logo, name, signature); one with something to turn on is a row: with what, and what happens to the coins it already holds
    way_of = STEPS.load()['chains']
    signs = lambda v: {lang: ('、' if lang == 'zh' else ', ').join(x[lang] for x in SIG.short_names([r for r in v['sig_sets'] if r['role'] == ('default' if v['stage'] == 5 else 'selectable')])) for lang in ('en', 'zh')}
    card = lambda v: {'chain': mark(v), 'name': nm(v), 'href': chain_u(v), 'sig': signs(v)}
    tool_of = lambda v: STEPS.tool_of(v, way_of.get(v['id'], {}))
    row = lambda v: dict(card(v), tool=(lambda t: {'kind': t['kind'], 'url': t['url'], 'text': {'en': t['en'], 'zh': t['zh']}})(tool_of(v)), old=(way_of.get(v['id'], {}).get('old_coins') or {}).get('value'))
    rows = lambda vs: [row(v) for v in sorted(vs, key=lambda v: (STEPS.TOOLS.index(tool_of(v)['kind']), v['rank'] or 9999, v['name'].lower()))]
    # 0.7.32: the coins most readers hold come first (they were seven screens down on a phone), each with the answer its own page gives
    top = sorted((v for v in views if v['rank'] is not None), key=lambda v: v['rank'])[:LARGEST]
    says = lambda v: {lang: f"{'阶段' if lang == 'zh' else 'Stage'} {v['stage']} · {STAGE_NAMES[lang][v['stage']]}" for lang in ('en', 'zh')}
    # 0.7.41: the number first
    def can_of(vs):
        on, opt = [v for v in vs if v['stage'] == 5], [v for v in vs if v['stage'] == 4]
        n, k = len(vs), len(on) + len(opt)
        if not k:
            return {'en': f'None of the {n} has a post-quantum signature on mainnet.', 'zh': f'这 {n} 条的主网都没有抗量子签名。'}
        who = {'en': '; '.join([f"{join([v['name'] for v in on], 'en')}, by default"] * bool(on) + [f"{join([v['name'] for v in opt], 'en')}, opt-in"] * bool(opt)),
               'zh': '；'.join([f"{join([nm(v)['zh'] for v in on], 'zh')}（默认）"] * bool(on) + [f"{join([nm(v)['zh'] for v in opt], 'zh')}（可选）"] * bool(opt))}
        return {'en': f"{k} of the {n} {'has' if k == 1 else 'have'} post-quantum signatures on mainnet: {who['en']}.",
                'zh': f"{n} 条里有 {k} 条的主网有抗量子签名：{who['zh']}。"}
    same_big = len(big) == 2 and big[0]['stage'] == big[1]['stage']
    big_en = (f"{big[0]['name']} and {big[1]['name']} are at {stage_l(big[0]['stage'])['en']}." if same_big else
              ' '.join(f"{v['name']} is at {stage_l(v['stage'])['en']}." for v in big))
    big_zh = (f"{nm(big[0])['zh']}、{nm(big[1])['zh']}处于{stage_l(big[0]['stage'])['zh']}。" if same_big else
              ''.join(f"{nm(v)['zh']}处于{stage_l(v['stage'])['zh']}。" for v in big))
    top3 = lambda vs: '、'.join(nm(v)['zh'] if callable(nm) else v['name'] for v in sorted(vs, key=lambda v: v.get('rank') or 10 ** 6)[:3])  # the largest three, in the Chinese description
    pages.append({
        'slug': 'quantum-resistant-blockchains', 'group': 'research', 'foot': 'data', 'menu': False,
        'topic': ('coins', {'en': f'{use} chains on mainnet; on {dflt} of them it is the default for new wallets.', 'zh': f'{use} 条链的主网能用，其中 {dflt} 条的新钱包默认就用。'}, day_of([v for v in views if v['stage'] >= 4])), 'checked': note_of(day_of([v for v in views if v['stage'] >= 4])), 'checked_def': checked_def,
        'nav': {'en': 'Quantum-resistant blockchains: the list', 'zh': '抗量子区块链名单'},
        # 0.7.44: "tab_en" is the English page's <title> where people search in other words than its heading asks (searches read on 26 December)
        'tab_en': f"Quantum resistant crypto list: blockchains and coins ({ANS.month(asof, 'en')})",
        'title': {'en': f"Which cryptocurrencies are quantum resistant? The list ({ANS.month(asof, 'en')})",
                  'zh': f"抗量子币和区块链有哪些？名单（{month['zh']}）"},
        'desc': {'en': f'{dflt} blockchains use post-quantum signatures by default and holders can switch to them on {optin} more. The list, each with its scheme, start date and primary source.',
                 'zh': f'{dflt} 条区块链默认用抗量子签名，如 {top3(d5)}；另有 {optin} 条能用，但要自己换，如 {top3(d4_use)}。每条都写明方案、起始日期和出处。'},
        # 0.7.30: people ask which coins, so the first sentence names them all, then the count (every coin the same way; what its page says after the
        # answer word stays on its page)
        'lede': {'en': f"{join([v['name'] for v in d5], 'en')} use post-quantum (quantum-resistant) signatures by default on mainnet"
                       + f": {dflt} of the {total} blockchains we track, as of {say_date(asof, 'en')}. "
                       + (f"On {len(d4_use)} more they work, but holders must switch with a wallet or command: {join([v['name'] for v in d4_use], 'en')}. " if d4_use else '')
                       + (f"Another {len(d4_no)} chains accept these signatures on mainnet, but we haven’t verified a wallet or a command holders can run to use them. " if d4_no else '')
                       + f"That makes {use} with post-quantum signatures on mainnet. "
                       + (f"Of the {len(major)} major chains that need upgrading, {len(major_use)} {'offers' if len(major_use) == 1 else 'offer'} them. " if major_use else
                          f"None of the {len(major)} major chains that need upgrading offers them yet. ") + big_en,
                 'zh': f"主网默认用抗量子签名的有 {join([nm(v)['zh'] for v in d5], 'zh')}"
                       + f"，在本站跟踪的 {total} 条区块链里共 {dflt} 条（截至 {asof}）。"
                       + (f"另有 {len(d4_use)} 条能用，但要持币人自己用钱包或命令换：{join([nm(v)['zh'] for v in d4_use], 'zh')}。" if d4_use else '')
                       + (f"还有 {len(d4_no)} 条主网已接受这类签名，但没核实到持币人能用的钱包或命令。" if d4_no else '')
                       + f"主网能用抗量子签名的合计 {use} 条。"
                       + (f"需要升级的 {len(major)} 条主流链里，{len(major_use)} 条已经能用。" if major_use else
                          f"需要升级的 {len(major)} 条主流链里，还没有一条能用。") + big_zh},
        # the picture of the three groups; the sentence above, with every name, stays on the page as its text (0.7.31)
        'bar': {'lead': {'en': f'{use} chains accept post-quantum signatures on mainnet', 'zh': f'{use} 条链的主网接受抗量子签名'}, 'text': {'en': 'Show it as text', 'zh': '展开成文字'},
                'parts': [{'id': i, 'n': len(vs), 'a': a, 'b': b} for i, vs, a, b in (
                    ('default', d5, {'en': 'Mainnet default', 'zh': '主网默认'}, {'en': 'new wallets use it', 'zh': '新钱包就在用'}),
                    ('opt-in', d4_use, {'en': 'Mainnet opt-in', 'zh': '主网可选'}, {'en': 'holders must switch', 'zh': '要自己换，有工具'}),
                    ('no-wallet', d4_no, {'en': 'Mainnet opt-in', 'zh': '主网可选'}, {'en': 'no tool confirmed', 'zh': '没核实到工具'})) if vs]},
        'sections': [
            {'id': 'largest', 'h': {'en': f'Where the {len(top)} largest coins stand on quantum resistance', 'zh': f'市值最大的 {len(top)} 条链走到哪一步'},
             'body': [{'p': can_of(top)},
                      {'cards': [{'chain': mark(v), 'name': nm(v), 'href': chain_u(v), 'sig': says(v)} for v in top]}]},
            {'id': 'addresses', 'h': {'en': 'How many addresses', 'zh': '有多少地址'}, 'body': [{'p': load('data/usage.json')['note']}, usage_list(d5 + d4, nm)]},
            {'id': 'default', 'h': {'en': f'Mainnet default · {len(d5)}', 'zh': f'主网默认 · {len(d5)} 条'},
             'body': [{'p': {'en': 'New wallets use post-quantum signatures.', 'zh': '新钱包默认就用抗量子签名。'}}, {'cards': [card(v) for v in d5]}]},
            *([{'id': 'opt-in', 'h': {'en': f'Mainnet opt-in: works, but holders must switch · {len(d4_use)}', 'zh': f'主网可选：能用，但要自己换 · {len(d4_use)} 条'},
                'body': [{'p': {'en': 'Coins stay on classical signatures until their holder switches, with the wallet or command below.', 'zh': '不换就还是传统签名。用下面的钱包或命令换。'}}, {'rows': rows(d4_use)}]}] if d4_use else []),
            *([{'id': 'no-wallet', 'h': {'en': f'Mainnet opt-in: no official wallet or command confirmed · {len(d4_no)}', 'zh': f'主网可选：还没核实到官方钱包或命令 · {len(d4_no)} 条'},
                'body': [{'p': {'en': 'Mainnet accepts these signatures. The tools named here are not the project’s own, or are only for developers.', 'zh': '主网接受这类签名。表里写的工具，不是项目官方出的，或者只有给开发者用的。'}}, {'rows': rows(d4_no)}]}] if d4_no else []),
            {'id': 'how', 'h': {'en': 'What the list counts', 'zh': '名单怎么收'},
             'body': [{'p': {'en': 'A chain is listed above when its mainnet offers post-quantum signatures (stage 4 or 5), shown by a primary source: node code or a release, plus chain data that shows it is switched on.',
                             'zh': '主网支持抗量子签名（阶段 4 或 5），并且有原始出处证明（节点代码或发布版本，加上能看出已经启用的链上数据），才列在上面。'}},
                      {'p': not_rating},
                      {'links': [{'href': site + 'view/', 'text': {'en': f'All {total} chains by stage', 'zh': f'全部 {total} 条链按阶段分组'}},
                                 {'href': site + 'quantum-resistant-privacy-coins/', 'text': {'en': 'Privacy coins', 'zh': '隐私币'}},
                                 {'href': site + 'method/#stages', 'text': {'en': 'How stages are set', 'zh': '阶段怎么定'}},
                                 {'href': site + 'data/chains.csv', 'text': {'en': 'Download the data (CSV)', 'zh': '下载数据（CSV）'}}]}]},
        ],
        'qa': {'q': {'en': 'Which cryptocurrencies are quantum resistant?', 'zh': '抗量子币和区块链有哪些？'}, 'ids': [v['id'] for v in d5 + d4]},
        'sf': {'n': total, 'u': use, 'd': dflt, 'o': optin}, 'sf_ids': [v['id'] for v in sorted(d5 + d4, key=lambda v: (v['rank'] or 9999, v['name']))],
    })

    # 2. blockchains using ML-DSA signatures, grouped by where ML-DSA itself stands on each chain (0.7.27 acceptance): its own
    # signature sets in the data (sig_sets: an ML-DSA set, FIPS 204 track) and their roles, not the chain's stage, which may come
    # from another scheme (QRL signs with XMSS, Tidecoin with Falcon); pre-standard Dilithium is not ML-DSA and is listed apart
    order = lambda vs: sorted(vs, key=lambda v: (v['rank'] or 9999, v['name'].lower()))
    # a set counts as ML-DSA only when its source shows FIPS 204 ML-DSA itself: a set marked `conformance` (named ML-DSA, not shown
    # to be it) is a Dilithium-family set like the pre-standard ones
    is_ml = lambda r: bool(re.search(r'ml-dsa', r['scheme'], re.I)) and r.get('track') == 'std' and not r.get('conformance')
    is_dil = lambda r: bool(re.search(r'dilithium|ml-dsa', r['scheme'], re.I)) and not is_ml(r)
    LIVE = ('default', 'selectable', 'validators')

    def ml_status(v):
        rs = v.get('sig_sets') or []
        ms = [r for r in rs if is_ml(r)]
        if v['stage'] >= 4 and any(r['role'] in LIVE for r in ms):
            return 'live'
        if any(on_test(v, r) for r in ms):
            return 'test'
        if ms:
            return 'plan'
        if v['stage'] >= 4 and any(is_dil(r) and r['role'] in LIVE for r in rs):
            return 'pre'
        return None
    ml_of = {v['id']: ml_status(v) for v in views}
    grp = lambda k: order(v for v in views if ml_of[v['id']] == k)
    ml_live, ml_test, ml_plan, ml_pre = grp('live'), grp('test'), grp('plan'), grp('pre')
    ml = ml_live + ml_test + ml_plan
    ROLE_W = {'default': ('default', '默认'), 'selectable': ('opt-in', '自选'), 'validators': ('by validators', '验证人用'), 'testnet': ('testnet', '测试网'), 'devnet': ('developer network', '开发网'), 'released': ('in a release', '已随版本发布'),
              'proposed': ('planned', '打算用'), 'experimental': ('test build', '实验版本'), 'verify': ('verification only', '只做验证'), 'legacy': ('legacy', '旧版')}
    ROLE_W.update({k: (en, zh) for k, (zh, en) in SGL.DISPLAY_ROLES.items()})
    ROLE_W.update({'dedicated_testnet': ('separate testnet', '专用测试网'), 'released': ('released', '随版本发布'), 'proposed': ('proposed', ROLE_W['proposed'][1])})  # short enough for the phone's middle column
    PRE_W = {'pre2': ('NIST round 2', 'NIST 第二轮'), 'pre3': ('NIST round 3', 'NIST 第三轮')}

    ML_COLS = [{'en': 'Chain', 'zh': '链'}, {'en': 'Parameters', 'zh': '哪组参数'}, {'en': 'How it is used', 'zh': '怎么用'}, {'en': 'Date', 'zh': '日期'}, {'en': 'Source', 'zh': '出处'}]

    # on a network of the project's own at stage 1: what it is and what it checks, or it reads as holders signing there
    ML_STAGENET = {'waves': {'en': 'on Stagenet, its experimental network, for account scripts only', 'zh': '实验网 Stagenet，只验账户脚本'}}

    def ml_rows(v):
        """The rows of one chain: one per role and day, its note under its name in the first (0.7.56; a list of long lines before)."""
        n, st, rs = nm(v), ml_of[v['id']], v.get('sig_sets') or []
        pick = ([r for r in rs if is_ml(r) and r['role'] in LIVE] if st == 'live' else [r for r in rs if is_ml(r) and on_test(v, r)] if st == 'test' else
                [r for r in rs if is_dil(r) and r['role'] in LIVE] if st == 'pre' else [r for r in rs if is_ml(r)]) or [r for r in rs if is_ml(r) or is_dil(r)]
        # 0.7.31 (P218): a row says which parameter set, in what role, since when. Block heights, protocol and version numbers are on the
        # chain's own page; sets with the same role and day share one entry
        rows, row_src = {}, {}  # 0.7.56: a row opens its own source; every row of a chain opened the first one's
        for r in pick:
            ps = re.sub(r'\s*\([^()]*\)', '', r.get('params') or '').strip() or r['scheme']  # the sizes are on the designers page
            if is_dil(r) and not r.get('conformance') and not ps.lower().startswith('dilithium'):
                ps = r['scheme']
            d = since_day(v, r) or (named_day(v, r) if r['role'] in ('proposed', 'scheduled', 'experimental') else None)
            if not d and re.search(r'20\d\d', (r.get('since') or {}).get('en') or ''):
                en, zh = r['since']['en'].split('; start on mainnet')[0], r['since']['zh'].split('；主网从哪天')[0]
                d = (re.sub(r'20\d\d-\d\d(?:-\d\d)?', lambda m: say_since(m.group(0), 'en'), en[:1].lower() + en[1:]), zh)  # a day of something else (a README, when it was read): the record's own words say of what
            role, at = r['role'], on_test(v, r) if st == 'test' else None
            if at:
                role, d = at[0], at[1] or d
            elif role == 'testnet':  # out in a release; the chain's page has no testnet of it
                role = 'released'
            rows.setdefault((role, d), [])
            row_src.setdefault((role, d), (r.get('source'), r.get('since_source') if v['id'] in ML_STAGENET else None))
            if ps not in rows[role, d]:
                rows[role, d].append(ps)

        def set_names(sets, i):
            # 0.7.56: "ML-DSA-44/65/87": three full names took three lines on a phone
            ns = [m[1] for x in sets for m in [re.fullmatch(r'ML-DSA-(\d\d(?:, -\d\d)*)', x)] if m]
            if len(ns) == len(sets):
                return 'ML-DSA-' + '/'.join(sorted({n for s in ns for n in s.split(', -')}))
            return ('、' if i else ', ').join(SIG.params_zh(x).replace(', ', '、') if i else 'set not stated' if x == 'parameter set not stated' else x for x in sets)

        def when(role, d, i):
            lang = ('en', 'zh')[i]
            if not isinstance(d, str):
                return d[i][:1].upper() + d[i][1:] if d else ('出处没写日期' if i else 'The source gives no date')
            # 0.7.56: a day beside "planned" read as the day it is planned for: the words say what happened that day
            w = {'proposed': ('', ' 提出'), 'scheduled': ('', '')}.get(role, ('Since ', ' 起'))
            return say_since(d, lang) + (w[1] if say_since(d, lang)[-1:].isdigit() else w[1].strip()) if i else w[0] + say_since(d, lang)
        # the same sets in the same role twice (a second proposal, or a row without a day): the earliest day says it
        rows = {k: s for k, s in rows.items() if not any(o != k and o[0] == k[0] and isinstance(o[1], str) and set(s) <= set(t) and (not isinstance(k[1], str) or o[1] < k[1]) for o, t in rows.items())}
        note = {'en': '', 'zh': ''}
        others = sorted({r['scheme'] for r in rs if r['role'] in LIVE and not is_ml(r)})
        if st == 'plan' or v['id'] in ML_STAGENET:  # 0.7.39: "proposed" beside a chain at stage 1 read as stage 2, which has that name: the row says the stage itself
            note = {'en': f"Stage {v['stage']}, {STAGE_NAMES['en'][v['stage']]}", 'zh': f"阶段 {v['stage']}「{STAGE_NAMES['zh'][v['stage']]}」"}
            if v['id'] in ML_STAGENET:
                note = {'en': f"{note['en']}; {ML_STAGENET[v['id']]['en']}", 'zh': f"{note['zh']}；{ML_STAGENET[v['id']]['zh']}"}
        if st == 'pre':
            r0 = pick[0]
            w = r0.get('conformance') or dict(zip(('en', 'zh'), (lambda t: (f"{t[0]} Dilithium, the version before FIPS 204", f"{t[1]}的 Dilithium，FIPS 204 之前的版本"))(PRE_W.get(r0.get('track'), ('pre-standard', '标准之前')))))
            note = {'en': w['en'][0].upper() + w['en'][1:], 'zh': w['zh']}
        elif st != 'live' and v['stage'] >= 4 and others:
            o = ', '.join(others)
            note = {'en': f'Its mainnet signs with {o}, not ML-DSA', 'zh': f"主网上用的是 {'、'.join(others)}，不是 ML-DSA"}
        # the code shows the check exists, the network's own record since when: a source each
        src = lambda u, day=None: {'src': [{'href': u, 'text': source_kind(u)}] + ([{'href': day, 'text': {'en': 'Record', 'zh': '启用记录'}}] if day else [])} if u else {'en': '—', 'zh': '—'}
        two = lambda f: {'en': f(0), 'zh': f(1)}
        first = {'t': n, 'chain': mark(v)}
        return [[dict(first, sub=note) if not k and note['en'] else first,
                 two(lambda i: set_names(sets, i)),
                 two(lambda i: (lambda x: x[:1].upper() + x[1:])(ROLE_W.get(role, (role, role))[i])), two(lambda i: when(role, d, i)), src(*row_src[role, d])] for k, ((role, d), sets) in enumerate(rows.items())]
    ML_NOT = [ML_COLS[0], ML_COLS[1], {'en': 'How far', 'zh': '到哪一步'}, {'en': 'Date', 'zh': '日期'}, ML_COLS[4]]  # not on mainnet: nobody chooses it there
    pages.append({
        'slug': 'ml-dsa', 'group': 'research', 'foot': 'data', 'menu': False,
        'topic': ('algos', {'en': f'{len(ml_live)} chains on mainnet, {len(ml_test)} on a test network only.', 'zh': f'主网能用的有 {len(ml_live)} 条，只在测试网的有 {len(ml_test)} 条。'}, day_of(ml_live + ml_test + ml_plan)), 'checked': note_of(day_of(ml_live + ml_test + ml_plan)), 'checked_def': checked_def,
        'nav': {'en': 'Blockchains using ML-DSA signatures', 'zh': '用 ML-DSA 签名的区块链'},
        'title': {'en': f"Which blockchains use ML-DSA signatures? {len(ml_live)} on mainnet ({month['en']})",
                  'zh': f"哪些区块链用 ML-DSA 签名？主网能用 {len(ml_live)} 条（{month['zh']}）"},
        'desc': {'en': f'The {len(ml)} blockchains that use or propose ML-DSA (FIPS 204, formerly CRYSTALS-Dilithium), grouped by where ML-DSA stands on each, with parameter sets and source.',
                 'zh': f'用或提议用 ML-DSA（FIPS 204，前身是 CRYSTALS-Dilithium）的 {len(ml)} 条区块链，按 ML-DSA 在每条链上走到哪一步分组，每条写明参数集和出处。'},
        'lede': {'en': f"ML-DSA signatures work on mainnet on {len(ml_live)} of the {total} blockchains we track; on {len(ml_test)} they run only on a test network, and on {len(ml_plan)} they are proposed, in research or verification only (as of {say_date(asof, 'en')}). "
                       'It is NIST’s FIPS 204, formerly CRYSTALS-Dilithium.',
                 'zh': f'主网能用 ML-DSA 签名的有 {len(ml_live)} 条；只在测试网的有 {len(ml_test)} 条；还在提案、研究，或只能验证的有 {len(ml_plan)} 条（本站跟踪 {total} 条，截至 {asof}）。'
                       'ML-DSA 是 NIST 的 FIPS 204 标准，前身是 CRYSTALS-Dilithium。'},
        'sections': [
            {'id': 'mainnet', 'h': {'en': f'ML-DSA signatures live on mainnet: {len(ml_live)} chains', 'zh': f'主网上已能用 ML-DSA 签名：{len(ml_live)} 条'},
             'body': [{'table': {'cols': ML_COLS, 'group': True, 'mute': [1, 2, 3, 4], 'cls': 'ml', 'fold': 1, 'rows': [r for v in ml_live for r in ml_rows(v)]}}]},
            *([{'id': 'testnet', 'h': {'en': f'ML-DSA on a test network only: {len(ml_test)} chains', 'zh': f'ML-DSA 只在测试网上：{len(ml_test)} 条'},
                'body': [{'table': {'cols': ML_NOT, 'group': True, 'mute': [1, 2, 3, 4], 'cls': 'ml', 'fold': 1, 'rows': [r for v in ml_test for r in ml_rows(v)]}}]}] if ml_test else []),
            {'id': 'proposals', 'h': {'en': f'ML-DSA proposed, in research or verification only: {len(ml_plan)} chains', 'zh': f'ML-DSA 在提案、研究中或只做验证：{len(ml_plan)} 条'},
             'body': [{'table': {'cols': ML_NOT, 'group': True, 'mute': [1, 2, 3, 4], 'cls': 'ml', 'fold': 1, 'rows': [r for v in ml_plan for r in ml_rows(v)]}},
                      *([{'p': {'en': '“Verification only”: mainnet checks ML-DSA signatures, in contracts or from other chains; accounts do not sign with it.',
                                'zh': '「只做验证」指主网能验证 ML-DSA 签名（合约里的或其他链的），账户本身不用它签名。'}}] if any(is_ml(r) and r['role'] == 'verify' for v in ml_plan for r in v['sig_sets']) else [])]},
            *([{'id': 'dilithium-family', 'h': {'en': f'Dilithium-family signatures on mainnet, not shown to be FIPS 204 ML-DSA: {len(ml_pre)} chains', 'zh': f'主网用 Dilithium 系签名，但没有证据表明是 FIPS 204 ML-DSA：{len(ml_pre)} 条'},
                'body': [{'table': {'cols': ML_COLS, 'group': True, 'mute': [1, 2, 3, 4], 'cls': 'ml', 'fold': 1, 'rows': [r for v in ml_pre for r in ml_rows(v)]}}]}] if ml_pre else []),
            {'id': 'about-ml-dsa', 'h': {'en': 'What ML-DSA is', 'zh': 'ML-DSA 是什么'},
             'body': [{'p': {'en': 'ML-DSA is a lattice-based signature that NIST published as FIPS 204 in August 2024, in three parameter sets: ML-DSA-44, ML-DSA-65 and ML-DSA-87.',
                             'zh': 'ML-DSA 是基于格的签名，NIST 于 2024 年 8 月发布为 FIPS 204，有三组参数：ML-DSA-44、ML-DSA-65 和 ML-DSA-87。'}},
                      {'p': not_rating},
                      {'links': [{'href': FIPS204_URL, 'text': {'en': 'FIPS 204 at NIST', 'zh': 'NIST 的 FIPS 204'}},
                                 {'href': site + 'designers/#sig-sizes', 'text': {'en': 'Key and signature sizes', 'zh': '公钥和签名大小'}},
                                 {'href': site + 'quantum-resistant-blockchains/', 'text': {'en': f'All {use} chains with post-quantum signatures on mainnet', 'zh': f'主网能用抗量子签名的全部 {use} 条链'}}]}]},
        ],
        'qa': {'q': {'en': 'Which blockchains use ML-DSA signatures?', 'zh': '哪些区块链用 ML-DSA 签名？'}, 'ids': [v['id'] for v in ml_live + ml_test + ml_plan]},
        'sf': {'n': len(ml), 'm': len(ml_live), 'a': total}, 'sf_ids': [v['id'] for v in sorted(ml, key=lambda v: (v['rank'] or 9999, v['name']))],
    })

    # 3. quantum computer threat to crypto holders
    expo = sorted((v for v in views if v.get('expo') and v['expo'].get('figure')), key=lambda v: v['rank'] or 9999)
    nist = next((j for j in ((gov or {}).get('jurisdictions') or []) if j['id'] == 'us-nist'), None)
    nist_ms = [x for x in (nist or {}).get('milestones', []) if x.get('verified')]
    # 0.7.56: the federal deadline moved to its own row in the data (EO 14412) and fell off this page
    eo = next((x for j in ((gov or {}).get('jurisdictions') or []) if j['id'] == 'us-eo' for x in j['milestones'] if x.get('verified') and x['year'] == 2031), None)
    eo_li = [(2031, {'text': {'en': 'US federal high-value and high-impact systems: post-quantum signatures by 31 December 2031, key establishment by 31 December 2030.', 'zh': '美国联邦的高价值、高影响系统：2031-12-31 前改用抗量子签名，密钥建立 2030-12-31 前。'}, 'src': [{'href': eo['url'], 'text': {'en': 'Executive Order 14412', 'zh': '第 14412 号行政令'}}]})] if eo else []
    btc = next((v for v in views if v['id'] == 'bitcoin'), None)
    no_use = total - use  # chains whose own page says Not yet
    btc_m = btc and btc.get('expo') and (re.match(r'([\d.]+ million) BTC', btc['expo']['figure']), re.match(r'([\d.,]+ 万枚) BTC', btc['expo'].get('figure_zh') or ''))
    btc_n = btc_m and all(btc_m) and [m[1] for m in btc_m]
    # (0.7.27 acceptance) figure · who · when, not "figure (who, when)": a publisher's own brackets would sit inside ours
    exp_row = lambda v: [{'t': nm(v), 'chain': mark(v)}, {'en': v['expo']['figure'], 'zh': v['expo'].get('figure_zh') or v['expo']['figure']},
                         {'t': {'en': v['expo'].get('publisher') or '—', 'zh': v['expo'].get('publisher_zh') or v['expo'].get('publisher') or '—'}, 'href': v['expo']['source_url']},
                         {'en': say_date(v['expo']['date'], 'en') if v['expo'].get('date') else '—', 'zh': v['expo'].get('date') or '—'}]
    qa_row = lambda q, ans, who, href, day: [{'en': q[0], 'zh': q[1]}, {'en': ans[0], 'zh': ans[1]}, {'t': {'en': who[0], 'zh': who[1]}, 'href': href}, {'en': day[0], 'zh': day[1]}]
    pages.append({
        'slug': 'quantum-threat', 'group': 'research', 'foot': 'data', 'menu': False,
        'topic': ('threat', {'en': 'None can break the signatures today; coins whose public key is on chain would be first.', 'zh': '现在的量子计算机还破解不了签名；以后够强了，公钥已经公开的币最先受影响。'}, day_of(expo, (nist or {}).get('checked_at') or (gov or {}).get('checked_at'))), 'checked': note_of(day_of(expo, (nist or {}).get('checked_at') or (gov or {}).get('checked_at'))), 'checked_def': checked_def,
        'nav': {'en': 'What a quantum computer threatens', 'zh': '量子计算机威胁的是什么'},
        'tab_en': 'Will quantum computers break Bitcoin and crypto? What is exposed',
        'title': {'en': 'Quantum computer threat to crypto holders: what is exposed and where chains stand', 'zh': '量子计算机对持币人有什么威胁？'},
        'desc': {'en': "No quantum computer that exists can break Bitcoin's signatures. What a large enough one could do, and which coins are exposed.",
                 'zh': '现有的量子计算机破解不了比特币的签名。将来足够大的能做什么、哪些币的公钥已经公开、各条链走到哪一步，都附出处。'},
        # 0.7.30: the first sentence answers "will quantum computing break Bitcoin?"; both halves are the two sources of the first section
        'lede': {'en': "Today's quantum computers cannot break Bitcoin's signatures: none is powerful enough (NIST, October 2026). A large enough one could work out a private key from its public key (BIP-360), so coins whose public key is already on chain would be reached first.",
                 'zh': '现在的量子计算机还破解不了比特币的签名：足够强的还没造出来（NIST，2026 年 10 月）。以后够强了，能从公钥推出私钥（BIP-360），所以公钥已经公开的币最先受影响。'},
        'nums': [{'n': {'en': 'None yet', 'zh': '目前没有'}, 't': {'en': 'can break the signatures in use', 'zh': '能破解现用签名的量子计算机'}, 's': {'en': 'NIST, October 2026', 'zh': 'NIST，2026 年 10 月'}, 'href': IR8547_URL},
                 {'n': {'en': f'{no_use} of {total}', 'zh': f'{no_use} 条'}, 't': {'en': 'chains have no post-quantum signatures on mainnet', 'zh': '链的主网还不能用抗量子签名'}, 's': {'en': up_text('day', asof, 'en'), 'zh': f"收录 {total} 条 · {up_text('day', asof, 'zh')}"}, 'href': site + 'quantum-resistant-blockchains/'},
                 *([{'n': {'en': btc_n[0], 'zh': btc_n[1]}, 't': {'en': 'BTC sit where the public key is already on chain', 'zh': 'BTC 的公钥已经公开'}, 's': {'en': f"{btc['expo']['publisher']} · {up_text('week', btc['expo']['date'], 'en')}", 'zh': f"{btc['expo'].get('publisher_zh') or btc['expo']['publisher']} · {up_text('week', btc['expo']['date'], 'zh')}"}, 'href': site + 'quantum-threat/#exposed'}] if btc_n else [])],
        'sections': [
            {'id': 'bitcoin', 'h': {'en': "Can a quantum computer break Bitcoin's signatures?", 'zh': '量子计算机能破解比特币的签名吗？'},
             'body': [{'table': {'cols': [{'en': 'Question', 'zh': '问题'}, {'en': 'Answer', 'zh': '答案'}, {'en': 'Who says so', 'zh': '谁说的'}, {'en': 'Date', 'zh': '日期'}], 'rows': [
                 qa_row(('Can one that exists do it?', '现有的能吗？'), ('No. None powerful enough exists.', '不能，足够强的还没有。'), ('NIST IR 8547', 'NIST IR 8547'), IR8547_URL, ('October 2026', '2026 年 10 月')),
                 qa_row(('And a large enough one?', '足够大的呢？'), ('Yes: it could work out the private key from the public key. When or if one will come is unclear.', '能从公钥推出私钥。什么时候出现、会不会出现，都还不清楚。'), ('BIP-360, draft', 'BIP-360（草案）'), BIP360_URL, ('December 2026', '2026 年 12 月')),
                 qa_row(('How large?', '要多大？'), ('Google researchers estimate fewer than 500,000 physical qubits, in a few minutes: about one twentieth of earlier estimates.', '谷歌研究人员估算：不到 50 万个物理量子比特，几分钟；约为此前估算的二十分之一。'), ('Google Research', '谷歌研究院'), 'https://research.google/blog/safeguarding-cryptocurrency-by-disclosing-quantum-vulnerabilities-responsibly/', ('March 2026', '2026 年 3 月')),
                 qa_row(('And a payment waiting to confirm?', '转账等待确认时呢？'), ('Its public key shows too. In the paper’s model, 13 to 37 networked machines derive the private key in about 21 seconds and beat confirmation 96.6% of the time on Bitcoin, 9.8% on Ethereum. No such machine exists.', '公钥也是公开的。按论文的模型，13 到 37 台联网的机器约 21 秒算出私钥，赶在确认前得手的概率：比特币 96.6%，以太坊 9.8%。这样的机器还不存在。'), ('Paper led by Google researchers, table 1', '谷歌研究人员领衔的论文，表 1'), 'https://arxiv.org/abs/2612.13694', ('December 2026', '2026 年 12 月'))]}},
                      {'p': {'en': 'The same holds for every chain that signs with ECDSA, EdDSA or Schnorr.', 'zh': '用 ECDSA、EdDSA 或 Schnorr 签名的链都一样。'}},
                      {'links': [{'href': 'https://arxiv.org/abs/2603.28846', 'text': {'en': 'Google’s March paper', 'zh': '谷歌 3 月的论文'}}]},
                      {'links': [{'href': site + 'did-ai-break-bitcoin/', 'text': {'en': "Did AI break Bitcoin's signatures?", 'zh': 'AI 攻破比特币的签名了吗？'}}]}]},
            {'id': 'exposed', 'h': {'en': 'Coins with a public key already on chain', 'zh': '公钥已经公开在链上的币'},
             'tl': {'en': 'Some addresses show their public key only once coins are sent from them; others show it from the start.',
                    'zh': '有些地址转出时才公开公钥，有些从一开始就公开。'},
             'body': [{'table': {'fold': 1, 'cols': [{'en': 'Chain', 'zh': '链'}, {'en': 'Coins with a public key on chain', 'zh': '公钥已公开的币'}, {'en': 'Who counted', 'zh': '谁统计的'}, {'en': 'Date', 'zh': '日期'}], 'rows': [exp_row(v) for v in expo]}},
                      {'p': {'en': 'In the week to 6 December 2026, 341,000 BTC moved off exposed addresses, the largest weekly drop since 2011, mostly exchanges moving cold wallets.', 'zh': '截至 2026-12-06 的一周，34.1 万枚 BTC 从已暴露的地址转走，是 2011 年以来最大的单周降幅，多数是交易所转移冷钱包。'}},
                      {'links': [{'href': 'https://research.glassnode.com/the-week-onchain-week-49-2026/', 'text': {'en': 'Glassnode, week 49', 'zh': 'Glassnode 第 49 周'}}]}]},
            {'id': 'when', 'h': {'en': 'When', 'zh': '什么时候'},
             'body': [{'p': {'en': 'We do not forecast a year. Governments have set dates for their own systems, not for blockchains:',
                             'zh': '本站不预测年份。各国政府给自己的系统定了期限，不是给区块链定的：'}},
                      *([{'list': [li for _, li in sorted([(x['year'], {'text': {'en': x['what_en'], 'zh': x['what_zh']}, 'src': [{'href': x['url'], 'text': {'en': 'NIST, 30 December 2026', 'zh': 'NIST，2026-12-30'}}]}) for x in nist_ms] + eo_li, key=lambda t: t[0])]}] if nist_ms else []),
                      {'links': [{'href': site + 'official/', 'text': {'en': 'Every government deadline', 'zh': '全部政府期限'}}]}]},
            {'id': 'what-to-do', 'h': {'en': 'Where the chains stand', 'zh': '各条链走到哪一步'},
             'body': [{'list': [{'en': f'{use} chains, at stage 4 or 5, have post-quantum signatures on mainnet.', 'zh': f'{use} 条链在阶段 4、5，主网有抗量子签名。'},
                                {'text': {'en': f"Bitcoin: stage {btc['stage']}, {STAGE_NAMES['en'][btc['stage']].lower()}.", 'zh': f"比特币：阶段 {btc['stage']}，{STAGE_NAMES['zh'][btc['stage']]}。"}, 'src': [chain_l(btc)], 'chain': mark(btc)},
                                {'en': 'The other chains have none on mainnet; their pages give each step with its date and source.', 'zh': '其他链的主网还没有；链页面写明每一步的日期和出处。'}]},
                      {'p': not_rating},
                      {'links': [{'href': site + 'quantum-address-check/', 'text': {'en': 'Quantum address check', 'zh': '地址公钥自查'}},
                                 {'href': site + 'quantum-resistant-blockchains/', 'text': {'en': f'The {use} chains with post-quantum signatures', 'zh': f'能用抗量子签名的 {use} 条链'}},
                                 {'href': site + 'questions/', 'text': {'en': 'Common questions', 'zh': '常见问题'}}]}]},
        ],
        'qa': {'q': {'en': 'What is the quantum computer threat to crypto holders?', 'zh': '量子计算机对持币人有什么威胁？'}, 'ids': []},
        'sf': {'n': total, 'u': use},
    })
    pages.append(ai_page(views))  # 0.7.34: December 2026, AI and elliptic curves
    pages.append(layer2_page(views))  # 0.7.30: Ethereum layer 2s, which have no chain page each
    # 4. (0.7.31) which privacy coins are quantum resistant? For each one we track, two answers that must not be mixed: could coins be
    # stolen, and could past payments be read (data/privacy-coins.json, each from a primary source). Its own question and heading, so
    # it does not compete with the list page; coins we do not track are named as not checked, never given a stage
    pc, at = privacy_coins(), {v['id']: v for v in views}
    moved = [f"{c['id']} (written at stage {c['stage']}, now {at[c['id']]['stage'] if c['id'] in at else 'not listed'})" for c in pc['coins'] if c['id'] not in at or at[c['id']]['stage'] != c['stage']]
    if moved:
        sys.exit(f"{PRIVACY_COINS}: rewrite the answers and their stage: {', '.join(moved)}")
    for x in pc['pending']:
        if x['id'] in at:  # listed since: the page has no answer on it yet, and the build goes on
            print(f"WARNING {PRIVACY_COINS}: {x['id']} is listed now: write its two answers and move it to `coins`")
    P_LABEL = {'theft': {'en': 'Payments: ', 'zh': '付款签名：'}, 'past': {'en': 'Past payments: ', 'zh': '过去的付款：'}}

    def privacy_item(c, k):
        text = {lang: f"{P_LABEL[k][lang]}{c[k][lang]}" for lang in ('en', 'zh')}
        return {'text': text, 'src': c[k]['src']} if c[k].get('src') else text
    # the coin (its mark, name and page, as on the list page), then its two answers
    p_coin = lambda v: {'chain': mark(v), 'name': nm(v), 'href': chain_u(v), 'sig': v['ticker']}
    privacy_block = lambda c: {'coin': p_coin(at[c['id']]), 'list': [privacy_item(c, 'theft'), privacy_item(c, 'past')]}
    p_old, p_new = [c for c in pc['coins'] if c['group'] == 'classical'], [c for c in pc['coins'] if c['group'] == 'native']
    names = lambda cs, lang: join([nm(at[c['id']])[lang] for c in cs], lang)
    # 0.7.61: one line a case. Zcash is the coin with it on some addresses; when another one joins it, or Zcash moves on, the build stops for new words
    p_l, p_some, p_none = (('Post-quantum from the start', '一开始就用抗量子密码'), ('In part', '部分能用'), ('Not available yet', '还不能用')), [c['id'] for c in p_old if at[c['id']]['stage'] >= 4], [c for c in p_old if at[c['id']]['stage'] < 4]
    if p_some != ['zcash'] or 'monero' not in {c['id'] for c in p_none}:
        sys.exit(f'{PRIVACY_COINS}: the answer at the head of the page names Zcash alone as partly post-quantum and Monero as not yet; now partly: {", ".join(p_some)}. Rewrite p_rest')
    p_rest = [(p_l[1], ('Zcash, on addresses whose payments are public', 'Zcash，限付款公开的那类地址')), (p_l[2], (f'Monero and {len(p_none) - 1} others', f'门罗币等 {len(p_none)} 个'))]
    pages.append({
        'slug': 'quantum-resistant-privacy-coins', 'group': 'research', 'foot': 'data', 'menu': False,
        'topic': ('coins', case_rows([(p_l[0], (f'{len(p_new)} small coins', f'{len(p_new)} 个小币')), *p_rest]), pc['reviewed']),
        'checked': {'en': f"Checked {say_date(pc['reviewed'], 'en')}",
                    'zh': f"核对于 {pc['reviewed']}"},
        'nav': {'en': 'Privacy coins and quantum computers', 'zh': '隐私币与量子计算机'},
        'tab_en': f"Quantum resistant privacy coins, checked one by one ({ANS.month(asof, 'en')})",
        'title': {'en': f"Quantum resistance in privacy coins ({ANS.month(asof, 'en')})", 'zh': f"隐私币的抗量子进度（{month['zh']}）"},
        'desc': {'en': 'For Zcash, Monero and other privacy coins: which signature spends the coins, and could a quantum computer read past payments? Two answers per coin, with sources.',
                 'zh': 'Zcash、门罗币等隐私币：付款用哪种签名，量子计算机会不会读出过去的付款？每个币分开回答，都附出处。'},
        **answer_rows([(p_l[0], (f"{names(p_new, 'en')}, all small coins", f"{names(p_new, 'zh')}，都是小币")), *p_rest],
                      ('No upgrade can hide past payments already on chain', '已上链的付款，升级也藏不回去')),
        'sections': [
            {'id': 'larger', 'h': {'en': 'Privacy coins that still need an upgrade', 'zh': '还需要升级的隐私币'},
             'tl': {'en': 'Two questions for each: which signature spends the coins, and could a quantum computer read past payments?', 'zh': '每个币两个问题：付款用哪种签名，量子计算机会不会读出过去的付款。'},
             'body': [privacy_block(c) for c in p_old]},
            {'id': 'built-in', 'h': {'en': 'Privacy coins built on post-quantum cryptography', 'zh': '一开始就用抗量子密码的隐私币'}, 'body': [privacy_block(c) for c in p_new]},
            {'id': 'not-checked', 'h': {'en': 'Not checked', 'zh': '没有查过的'},
             'body': [{'list': [{'en': f"Among the ten largest privacy coins on CoinGecko: {join(pc['not_checked'], 'en')}. That says nothing about them.",
                                          'zh': f"CoinGecko 市值前十的隐私币里，没有查过 {join(pc['not_checked'], 'zh')}。这不代表它们好或不好。"}]},
                      {'p': {'en': "Breaking classical signatures takes a quantum computer far larger than today's.", 'zh': '传统签名要远比今天强大的量子计算机才破得了。'}},
                      {'p': not_rating},
                      {'links': [{'href': site + 'quantum-resistant-blockchains/', 'text': {'en': 'Every chain with post-quantum signatures', 'zh': '全部能用抗量子签名的链'}},
                                 {'href': site + 'quantum-threat/', 'text': {'en': 'What a quantum computer threatens', 'zh': '量子计算机威胁的是什么'}}]}]},
        ],
        'more': [*pc['more'], {**pc['not_checked_src'], 'for': {'en': 'The ten largest privacy coins', 'zh': '市值前十的隐私币'}}],
        'qa': {'q': {'en': 'Which privacy coins are quantum resistant?', 'zh': '哪些隐私币用抗量子密码？'}, 'ids': [c['id'] for c in pc['coins']], 'day': pc['reviewed']},
        'sf': {'n': len(pc['coins']), 'b': len(p_new)}, 'sf_ids': [c['id'] for c in pc['coins']],
    })
    for p in pages:  # 0.7.60: every one of them is a topic: its cover, and the name of its kind
        p['cover'], p['kind'] = CV.cover(p, views), dict(TOPIC_GROUPS)[p['topic'][0]]
    pages.append(topics_page(pages, views))
    for p in pages:
        check_text_doc(p, f'answer page {p["slug"]}')
    return pages


def recent_events(views, upto, days=90, since=None):
    """Latest milestones: every chain's dated timeline events in the last `days` days to `upto`, newest first (the chain pages' records);
    with `since` (the first day of a month), everything from that day on, the entries dated by their month alone included.
    A row that carries a `group` text (en and zh, with {n}) and is not counted as progress is shown once for all the chains that
    have the same date, the same source and the same group text, when there are two or more: one line with the count and the chains
    by name, made from the data (0.7.11: the 15 chains that signed the same joint letter). Chain pages keep their own rows."""
    lo = (date.fromisoformat(upto) - timedelta(days=days)).isoformat()
    out = [{'id': v['id'], 'date': t['date'], 'type': t['type'], 'en': t['en'], 'zh': t.get('zh'), 'url': t.get('url'), 'np': t.get('np'), 'grp': t.get('grp'), 'plan': t.get('plan'), 'news': t.get('news')}
           for v in views for t in v['timeline'] if t.get('date') and (lo < t['date'] <= upto and len(t['date']) == 10 if since is None else MONTH.match(t['date']) and since[:len(t['date'])] <= t['date'] <= upto)]
    sets = {}
    for e in out:
        if e['np'] and e['grp']:
            sets.setdefault((e['date'], e['url'], json.dumps(e['grp'], sort_keys=True)), []).append(e)
    rows = []
    for e in out:
        g = e.pop('grp')
        k = (e['date'], e['url'], json.dumps(g, sort_keys=True)) if g and e['np'] else None
        if k and len(sets[k]) > 1:
            if sets[k][0] is not e:
                continue
            n = len(sets[k])
            e = {**e, 'en': g['en'].format(n=n), 'zh': g['zh'].format(n=n), 'ids': [x['id'] for x in sets[k]]}
        rows.append(e)
    return sorted(rows, key=lambda x: (x['date'], x['id']), reverse=True)


def stage_moves(views, lo, hi):
    """The stage changes a chain made itself after lo and up to hi, dated by the day it happened (share.py event_date), newest first: the
    /changes/ table and its week box. 0.7.56: a change without such a day only corrected our own record or followed a change of the
    rules, and one that happened before lo was read by us late; both stay in the chain's stage history, not here."""
    out = [{'id': v['id'], 'from': h['from'], 'to': h['to'], 'date': h['date'], 'url': h.get('url'), 'event': S.event_date(v, h)}
           for v in views for h in v['history'] if h.get('from') is not None and h['from'] != h['to'] and h['date'] <= hi and not S.own_correction(v, h)]
    return sorted((x for x in out if x['event'] and lo < x['event'] <= hi), key=lambda x: (x['event'], x['id']), reverse=True)


def release_diff(views, release, hist):
    """What changed for holders in this data version against the last archived one (archive/v/<version>/data/chains.json):
    chains whose stage changed, with the dated, sourced step from stage-history.json, and chains added. None with no earlier archive."""
    key = lambda v: tuple(int(x) for x in v.split('.'))
    cur = release['data_version']
    prev = sorted((p.name for p in ARCHIVE.iterdir() if (p / 'data' / 'chains.json').is_file() and key(p.name) < key(cur)), key=key) if ARCHIVE.exists() else []
    if not prev:
        return None
    # listed then and listed now: a chain that was only pending listing in the last version is a new chain in this one (0.7.38: xCoin)
    old = {c['id']: c['stage'] for c in json.loads((ARCHIVE / prev[-1] / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains'] if LST.is_listed(c)}
    stage = []
    for v in views:
        if v['id'] in old and old[v['id']] != v['stage']:
            step = next((h for h in sorted(hist['changes'].get(v['id'], []), key=lambda h: h['date'], reverse=True) if h['to'] == v['stage']), {})
            stage.append({'id': v['id'], 'from': old[v['id']], 'to': v['stage'], 'date': step.get('date'), 'url': step.get('source_url')})
    was = ARCHIVE / prev[-1] / 'manifest.json'
    was = json.loads(was.read_text(encoding='utf-8')) if was.is_file() else {}
    return {'version': cur, 'date': release['date'], 'prev': prev[-1], 'prev_date': was.get('date') or was.get('release_date'), 'stage': stage, 'added': [v['id'] for v in views if v['id'] not in old]}


def prerender(datas):
    """Run app.js once per page in Node (scripts/site/prerender.js) and return what each would put on its page."""
    with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as f:
        json.dump(datas, f, ensure_ascii=False)
        jobs = f.name
    try:
        app = jobs + '.app.js'  # with the words of data/rules.json in it, as it is served
        Path(app).write_text(rules.fill_js((SITE_SRC / 'app.js').read_text(encoding='utf-8')), encoding='utf-8')
        run = subprocess.run(['node', str(SITE_SRC / 'prerender.js'), jobs, app], capture_output=True, text=True)
        if run.returncode < 0:  # node was killed by a signal (seen under memory pressure, with no error of its own): try once more
            print(f'prerender was stopped by signal {-run.returncode}; running it again', file=sys.stderr)
            run = subprocess.run(['node', str(SITE_SRC / 'prerender.js'), jobs, app], capture_output=True, text=True)
        if run.returncode:
            sys.exit(f'prerender failed (exit code {run.returncode}):\n' + run.stderr[-3000:])
        return json.loads(run.stdout)
    finally:
        Path(jobs).unlink()
        Path(jobs + '.app.js').unlink(missing_ok=True)


# 0.7.5: pages that are many near-copies (one per filter value, one per pair of chains) are for sharing, not for search
# engines: noindex, and left out of the sitemap. The general /view/ page repeats the home table. 0.7.14: so are the version
# archive pages /v/<version>/ (11,000 px each, no question a searcher asks; /verify/ is the one way to them, the addresses keep working)
# 0.7.30: also every page about one designer and every comparison of two chains: near-copies that took the crawl from the chain pages.
# They keep their addresses, content and links; their index pages (/designers/, /compare/) stay in search. The rule is the kind of
# page, never a count, so a designer or a pair added later follows it
NOINDEX = re.compile(r'^(view/.|v/.|compare/.|designers/.)')
# /view/ groups the same chains as the list page, which owns the question: it points search engines there and stays out of the sitemap
CANONICAL = {'view/': 'quantum-resistant-blockchains/'}
# 0.7.38: a link to a list the reader picked (/view/?c=btc,sol) is served as this one page, so an app's link preview gets this one title: words that
# are true of any list ("All 115 chains by post-quantum stage" stood over three picked chains)
OG_TITLE = {'view/': {'en': 'How far these blockchains are on post-quantum signatures', 'zh': '这些链的抗量子签名走到了哪一步'}}


def in_search(d, rel):
    """Whether search engines are offered this page: in the sitemap and without a noindex tag (d: the page's data)."""
    return not (d.get('wpage') or NOINDEX.match(rel) or rel in CANONICAL)
# 0.7.5: the marker pages the owner counts in Cloudflare Web Analytics (requirement §5): images made, arrivals from X and Telegram,
# LinkedIn (0.7.38: ?via=linkedin) and (0.7.32) from the letters written to projects and authors: a link in one ends in ?via=mail
# 专页 12-10: every way a thing leaves the site counts, by what it is (a maker style, a ready news image, or a page shared from
# its menu) and how it left: /_/made/<style>/<kind>/
MADE_STYLES = ('board', 'chain', 'number', 'flash', 'compare', 'gov', 'designer', 'overview', 'page', 'attention', 'eco', 'said', 'steps')
MADE_KINDS = ('download', 'image', 'text', 'share', 'x', 'tg', 'reddit', 'linkedin', 'link', 'cite', 'embed')
MARKERS = ('err',) + tuple(f'from/{v}' for v in VIA) + tuple(f'made/{s}/{k}' for s in MADE_STYLES for k in MADE_KINDS)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='_site')
    ap.add_argument('--base', default=PUBLIC_BASE)
    ap.add_argument('--warn-page-checks', action='store_true', help='report editorial lint and rebuild the X summary in memory')
    ap.add_argument('--analytics', action='store_true', help='add the Cloudflare Web Analytics beacon to every page (the Pages deploy only; '
                    'never local previews or test builds, so their visits stay out of the counts)')
    ap.add_argument('--no-sw', action='store_true', help='switch the service worker off: ship scripts/site/sw-off.js as sw.js (it deletes the caches and '
                    'unregisters itself in every browser that has the worker) and register no worker from any page')
    ap.add_argument('--changes', default='data/changes', help='folder of weekly issues (tests pass a fixture folder)')
    for k, f in EXTRA.items():
        ap.add_argument(f'--{k}', default=f, help=f'reference data file (default {f})')
    args = ap.parse_args()
    EXTRA.update({k: getattr(args, k) for k in EXTRA})
    people, tl = load(EXTRA['people']), load(EXTRA['timeline'])
    tpages = text_pages()
    gloss = glossary()
    people = people and people_view(people, load(EXTRA_LABELS['people']))
    tl = tl and timeline_view(tl, load(EXTRA_LABELS['timeline']))
    econ_vocab = (load(EXTRA['econ'], None) or {}).get('vocab')
    base = args.base if args.base.endswith('/') else args.base + '/'
    out = (ROOT / args.out).resolve()

    removed = LST.removed()
    data, mc, mcap_date, checked, views, watch = site_all()  # `views`: the listed chains, which everything counts; `watch`: the watchlist
    att = attention_view(views, args.warn_page_checks)
    changes_dir = ROOT / args.changes
    # each issue's address is its file name (12-03): changes/YYYY-MM-DD/, and a patrol issue written on a day that already has a
    # corrections issue is YYYY-MM-DD-patrol.json, so it gets changes/YYYY-MM-DD-patrol/ instead of taking the other's address
    changes = sorted(({**json.loads(p.read_text(encoding='utf-8')), 'slug': p.stem} for p in changes_dir.glob('*.json')),
                     key=lambda x: (x['date'], x['slug']), reverse=True) if changes_dir.exists() else []
    for c in changes:
        if not re.fullmatch(re.escape(c['date']) + r'(-[a-z]+)?', c['slug']):
            sys.exit(f"{args.changes}/{c['slug']}.json: the file name is the issue's date (YYYY-MM-DD), optionally followed by -word, as in -patrol")
    corrections(changes, {v['id'] for v in views + watch} | {r['id'] for r in removed})  # the Changes page keeps what it said about a project that was later removed
    head = headline(views, checked)
    tpages = tpages + answer_pages(views, head, data_as_of(views, checked), load(DEADLINES, None))  # 0.7.27: the answer pages, counted from the data
    xs, xposts = head['x'], x_history(views)
    months = milestone_months(views, checked)
    events = milestone_events(views)
    release = load('data/release.json')
    release = {'version': release['version'], 'date': release['published_on'],
               'data_version': data_version(release['version'])}
    archs = archives()
    far = SA.without_cards([a['version'] for a in archs])  # their chain cards are in the repository only
    fp, cfp = shot_fingerprint(views, months), card_fingerprint(views)
    cur = next((a for a in archs if a['version'] == release['data_version']), None)
    shots = matching_shots(cur, fp, cfp, shot_fingerprint(views, months, with_top=False))
    if not shots:
        print(f"note: no archive of data version {release['data_version']} matches the data yet (python3 scripts/archive.py makes it); "
              'chart downloads and chain share cards are left out', file=sys.stderr)
    chart_dl = []  # the files at charts/, when the current version is read in the repository
    if shots:
        shots['at'] = f"v/{shots['v']}/"
        if not SA.on_site(shots['v']):
            shots['at'], chart_dl = 'charts/', chart_files(shots['files'])
    hist = load('data/stage-history.json')
    method_versions = hist['method']
    rel = release_diff(views, release, hist)
    recent = recent_events(views, release['date'])
    # /changes/ top line (12-03): the stage changes of the last 90 days, from the stage history, newest first (no release numbers)
    # 0.7.26 (独立验收): up to the site's data date, not the release day: a change rated the day after the release (ETC 1→2 on
    # 12-21, Beijing) is on the chain page and in the stage history, so it is in this table too
    # 0.7.27 (独立验收 0.7.26 #2): and up to the newest dated stage change in the data, so the page's own HTML holds every change
    # its readers and crawlers should see, never fewer rows than a later render (a change rated after the data date counts too)
    hi90 = stream_upto(views, checked, release['date'])
    lo90 = (date.fromisoformat(hi90) - timedelta(days=90)).isoformat()  # 90 days to the day the table ends
    stage90 = stage_moves(views, lo90, hi90)
    asof = data_as_of(views, checked)
    streams = {lang: stream(views, hi90, lang) for lang in ('en', 'zh')}
    kept = {lang: stream(views, hi90, lang, min(MONTHS_FROM + '-01', stream_since(hi90))) for lang in ('en', 'zh')}  # what the month pages hold
    newest = streams['en'][0]['d'] if streams['en'] else ''  # for the green dot beside Updates in the menu (app.js hasNew)
    # the news style (requirement §8; 0.7.8 item 13): the stage changes of the last 30 days and the new progress of the last 7,
    # each with ready images at deploy and an entry on /changes/, the chain page and the image maker
    flash = S.flash_items(views, release['date'], recent)
    gov = S.gov_rows(load(DEADLINES, None))
    # One example chain per stage for the stage table: the highest-ranked coin at that stage, else the first listed.
    examples = []
    for s in range(6):
        at = sorted((v for v in views if v['stage'] == s), key=lambda v: (v['rank'] or 999, v['name']))
        examples.append({k: at[0][k] for k in ('id', 'name', 'zh_name', 'icon')} if at else None)
    names = {v['id']: {'en': v['name'], 'zh': v['zh_name'], 'icon': v['icon']} for v in views + watch}  # a change may name a chain pending listing
    names.update({r['id']: {'en': r['name'], 'zh': r.get('zh_name') or r['name'], 'icon': None} for r in removed if r['id'] not in names})
    mrank = {x['id']: x['rank'] for x in mc['coins']} if mc else {}
    # name_en: how an English page writes a coin whose own name is in Chinese (币安人生); a Chinese ticker is left out there
    left_out = sorted(({'rank': mrank.get(x['coingecko_id']),
                        'name': {'en': x['name_en'], 'zh': x['name']} if x.get('name_en') else x['name'],
                        'symbol': {'en': '', 'zh': x['symbol']} if CJK.search(x['symbol']) else x['symbol'],
                        'reason': data['not_listed_reasons'][x['reason']], 'note': x.get('note')}
                       for x in data.get('not_listed', []) if mrank.get(x['coingecko_id'])), key=lambda x: x['rank'])

    # Every coin the data leaves out (not_listed: tokens, and a network nobody outside can reach yet): a search for one says why it has no
    # page instead of offering a near miss. Rows: [English name, Chinese name when it differs, symbol, index into the reasons, for
    # a closed network its note as [English, Chinese] (else 0), and the other names readers use]; the reasons are [English, Chinese] pairs,
    # each once. They travel in app.js (every page's search boxes) and inline in the 404 page.
    tokens, tok_reasons = search_tokens(data, mrank)

    asset_src = {name: (SITE_SRC / name).read_bytes() for name in ('app.js', 'style.css', 'cards.js', 'address.js')}
    # the one chain search (search.js, PQSearch) goes in front of app.js, which calls it; the 404 page inlines it
    left_js = 'const PQ_LEFT=' + json.dumps([tokens, tok_reasons], ensure_ascii=False, separators=(',', ':')) + ';'
    asset_src['app.js'] = rules.fill_js(asset_src['app.js'].decode('utf-8')).encode('utf-8')  # {{id.en}}: data/rules.json
    asset_src['app.js'] = SEARCH_JS.encode('utf-8') + b'\n' + NEWS_JS.encode('utf-8') + b'\n' + SAY_JS.encode('utf-8') + b'\n' + left_js.encode('utf-8') + b'\n' + asset_src['app.js']
    asset_src['style.css'] = min_css(asset_src['style.css'].decode('utf-8')).encode('utf-8')
    css_text = asset_src['style.css'].decode('utf-8')
    css_by = {lg: css_in(css_text, lg) for lg in ('en', 'zh')}
    version = hashlib.sha256(b''.join(asset_src.values())).hexdigest()[:10]
    page_tpl = (SITE_SRC / 'page.html').read_text(encoding='utf-8')
    fonts_css = font_css(base)
    page_tpl = re.sub(r'[ \t]*<!--.*?-->\n?', '', page_tpl, flags=re.S)  # our own notes stay in the source (0.7.32)
    page_tpl = re.sub(r'\n[ \t]+(?=<)', '\n', page_tpl)  # the template's indentation is not sent (the home page's size limit is tight)

    def path_for(lang, p):
        return base + ('zh/' if lang == 'zh' else '') + p

    order = sorted(views, key=default_key)  # the home table's default order
    scatter = SIG.payload(rank={v['id']: v['rank'] for v in views}) if people else None
    vindex = None
    pages = []  # (lang, rel path, window.PQ data, title, description, json-ld: one object, a list of them, or None)
    for lang in ('en', 'zh'):
        t = TEXT[lang]
        common = {'lang': lang, 'base': base, 'repo': REPO, 'chips': {k: x for k, x in CHIPS.items() if k != 'broken'}, 'checked': checked, 'late': LATE, 'mcap_date': mcap_date,
                  'att_x': ((att or {}).get('last7') or {}).get('vs_52w_avg_x'),
                  'has_changes': bool(changes), 'newest': newest, 'data_url': REPO + '/tree/main/data', 'chain_count': len(views), 'top_n': TOP_N,
                  'release': release, 'examples': examples, 'site_url': ORIGIN + path_for(lang, ''), 'site_root': ORIGIN + path_for('en', ''), 'public_root': ORIGIN + PUBLIC_BASE,
                  'asof': asof, 'method': method_versions[-1]['version'], 'shots': shots, 'logo_svg': LOGO_SVG,
                  'extra': {'milestones': True, 'designers': bool(people), 'official': bool(tl), 'verify': bool(archs), 'attention': bool(att),
                            'pages': [dict({'slug': d['slug'], 'group': d['group'], 'foot': d.get('foot', ''), 'nav': page_text(d['nav'], lang)}, **({'menu': d['menu'] and page_text(d['menu'], lang)} if 'menu' in d else {})) for d in tpages]}, 'econ_vocab': econ_vocab,
                  'gloss': [{'t': x['term'][lang], 'd': x['def'][lang], 'm': x['match'][lang]} for x in gloss]}
        home = dict(common, page='home', famn=SIG.family_schemes(views), xs=xs, head=head, att7=att and dict(att['last7'], spark=att['spark']), chains=[home_view(v, lang) for v in views], watch=[{k: h[k] for k in WATCH_KEYS if k in h} for h in (home_view(v, lang) for v in watch)])
        # a card of the home page says "Researcher says", not who it is: there the whole sentence does
        full = {(t['chain'], t['url']): page_text(t['summary'], lang) for t in xposts if t['role'] != 'official'}
        home['news'] = [{**{k: e[k] for k in ('k', 'id', 'd', 't', 'x', 'role') if k in e}, 't': full.get((e['id'], e['url']), e['t']) if e.get('x') else e['t']} for e in one_per_chain(streams[lang], NEWS_N)]
        steps = stream_chains(views, streams[lang], lang)
        for e in home['news']:
            if e.get('x') and steps[e['id']].get('t'):
                e['ck'] = steps[e['id']]['t']
        site_ld = {'@context': 'https://schema.org', '@type': 'WebSite', 'name': t['brand'], 'url': ORIGIN + path_for(lang, ''),
                   'inLanguage': 'zh-Hans' if lang == 'zh' else 'en'}
        # dated by the data date the home page shows ("Data as of"), as its sitemap entry is
        seo = home_seo_fields(views)
        ld = {'@context': 'https://schema.org', '@type': 'Dataset', 'name': t['brand'],
              'description': t['home_desc'].format(**seo), 'url': ORIGIN + path_for(lang, ''),
              'inLanguage': 'zh-Hans' if lang == 'zh' else 'en', 'isAccessibleForFree': True, 'license': embeds.DATA_LICENSE['url'],
              'creator': {'@type': 'Person', 'name': embeds.AUTHOR, 'alternateName': embeds.HANDLE, 'url': embeds.AUTHOR_URL},
              'dateModified': asof,
              'distribution': [{'@type': 'DataDownload', 'encodingFormat': enc, 'contentUrl': ORIGIN + base + 'data/' + f}
                               for f, enc in (('chains.csv', 'text/csv'), ('chains.json', 'application/json'), ('network.json', 'application/json'))]}
        pages.append((lang, '', home, t['home_title'].format(**seo), t['home_desc'].format(**seo), [site_ld, ld]))
        # 0.7.5 sharing: the image maker, comparisons, filtered views and the corrections page. Their titles are their own
        # headings, read from the rendered page (below); each has its own link-preview card (og_jobs)
        hv = {v['id']: home_view(v, lang) for v in views}
        stp = STEPS.load()['chains']
        side = {v['id']: {'lad': STEPS.ladder(v['steps'], lambda r, v=v: S.reached(v, r)), 'goal': STEPS.goal_of(stp.get(v['id'], {}), lang, asof), 'sgn': v['sgt'][lang], 'old': (stp.get(v['id'], {}).get('old_coins') or {}).get('value')} for v in views}  # the comparison's own rows (0.7.31)
        cv = {v['id']: dict(hv[v['id']], card=S.card_of(v, lang, asof), listed=v.get('listed'), **{k: True for k in ('mig_part', 'gen_open') if v.get(k)}) for v in views}  # listed: the image's "Newly listed" tag
        if vindex is None:  # which filter values have chains: app.js's own filters decide (viewIndex), run once
            vindex = prerender([dict(home, page='views')])[0]['views']
        # a filter that leaves one chain shares that chain's facts, as /view/<filter>/ says them (the home list has no card data of its own)
        home['solo'] = {v['id']: S.mini(v, lang) for v in views if v['id'] in {x['ids'][0] for x in vindex if len(x['ids']) == 1}}
        # 0.7.13: the attention chart is one of the maker's styles; it draws from the complete weeks and months (the same rows the page's chart has)
        # the complete ones and the period still running (its last week or month, not over): a running period that is already the busiest is said so
        attc = {'weeks': [r[:7] for r in att['weeks'] if r[5]] + [r[:7] for r in att['weeks'][-1:] if not r[5]],
                'months': [r[:7] for r in att['months'] if r[5]] + [r[:7] for r in att['months'][-1:] if not r[5]],
                'end': att['last7']['to']} if att else None
        pages.append((lang, 'make/', dict(common, page='make', chains=list(cv.values()), nc=[v['id'] for v in views if S.nobody_holds({'id': v['id']})], watch=[{k: h[k] for k in WATCH_KEYS if k in h} for h in (home_view(v, lang) for v in watch)], flash=flash, gov=gov, board=S.board_facts(views, lang, asof, stp), said=SAID.page(SAID.load(), load('data/chains.json')['chains'], {v['id'] for v in views}, lang, asof), tl={v['id']: SAID.time_of(v, stp.get(v['id'], {}), lang, asof) for v in views}, **({'attc': attc} if attc else {})), ('给你的币做一张抗量子进度图' if lang == 'zh' else "Make a share image of your coin's post-quantum progress"), '', None))  # C22: a title with a reason to click
        # /compare/ lists the largest chains with a link to each pair among them (COMPARE_TOP)
        cmp_ids = [v['id'] for v in S.top20(views)][:COMPARE_TOP]
        pages.append((lang, 'compare/', dict(common, page='compare', chains=list(cv.values()), cmp_ids=cmp_ids, side=side), '', '', None))
        for a, b in itertools.combinations([v['id'] for v in S.top20(views)], 2):
            pages.append((lang, f'compare/{a}-vs-{b}/', dict(common, page='compare', chains=[cv[a], cv[b]], pick=[a, b], side={a: side[a], b: side[b]}), '', '', None))
        early = {v['id']: STEPS.early_of(v, STEPS.load()['chains'].get(v['id'], {}), lang, asof) for v in views if v['stage'] in (1, 2)}
        pages.append((lang, 'view/', dict(common, page='view', chains=list(hv.values()), early=early), '', '',
                      dict(list_ld(views, lang, asof, ORIGIN + path_for(lang, 'view/'), path_for(lang, '')), name='', description='')))
        for x in vindex:
            # a network status is the reader's clock's (app.js renderView): its page carries every chain, and the ones it had at the build
            net = x['k'] == 'net'
            pages.append((lang, f"view/{x['slug']}/", dict(common, page='view', chains=list(hv.values()) if net else [hv[i] for i in x['ids']],
                                                           **({'early': {i: early[i] for i in x['ids']}} if x['k'] == 'stage' and x['v'] in (1, 2) else {}),
                                                           view={'k': x['k'], 'v': x['v'], 'slug': x['slug'], **({'ids': x['ids']} if net else {})}), '', '', None))
        # /fix/?c=<id or short id> names the chain and fills its correction form (专页 12-10): every chain, only the fields it
        # needs (the short ids are worked out over all chains, as on the maker and comparison pages)
        pages.append((lang, 'fix/', dict(common, page='fix', chains=[{k: v[k] for k in ('id', 'name', 'zh_name', 'ticker', 'stage') if k in v} for v in list(cv.values()) + [home_view(w, lang) for w in watch]]), '', '', None))
        for v in views:
            nav = chain_nav(v, order)
            nm = v['zh_name'] if lang == 'zh' and v['zh_name'] else v['name']
            sp = ' ' if nm[-1].isascii() else ''
            page_u, badge_u, card_u, short_u = embed_urls(v, base)
            # the description and the structured data are cut from the rendered page (chain_card), after prerendering
            pages.append((lang, f"chains/{v['id']}/", dict(common, page='chain', chains=[v], nav=nav, embed={'page': page_u, 'badge': badge_u, 'card': card_u, 'short': short_u, 'w': embed_widths(v['stage'])},
                                                                  more=chain_answer_links(v), ans=page_answer(v, lang)),
                          ANS.title(v, lang), '', None))
        # a chain pending listing keeps its page (noindex, no badge, no card of its own, not in the sitemap): the page says what is missing
        for v in watch:
            nm = v['zh_name'] if lang == 'zh' and v['zh_name'] else v['name']
            sp = ' ' if nm[-1].isascii() else ''
            pages.append((lang, f"chains/{v['id']}/", dict(common, page='chain', chains=[v], wpage=True, ans=page_answer(v, lang)), ANS.title(v, lang), '', None))
        # a project moved out for good (data/removed.json): its old address answers with a page that says so, never a 404
        for r in removed:
            rd = {'slug': 'removed', 'title': {'en': f"{r['name']} was removed from the tracker", 'zh': f"{r['name']} 已移出本站"},
                  'desc': {'en': f"{r['name']} was removed on {r['date']}: {r['reason']['en']}", 'zh': f"{r['name']} 于 {r['date']} 移出：{r['reason']['zh']}"},
                  'sections': [{'id': 'removed', 'body': [
                      {'p': {'en': f"Removed on {r['date']}. {r['reason']['en']}", 'zh': f"{r['date']} 移出。{r['reason']['zh']}"}},
                      {'p': {'en': 'It is no longer in the table, the charts or any count, and its badge and share images now say it was removed. Listing is not a recommendation or a rating.',
                             'zh': '它已不在主表、图表和任何数字里，徽章和分享图也改为说明它已移出。收录不代表推荐，也不是对项目的评级。'}},
                      {'links': [{'href': r['source'], 'text': {'en': 'Source', 'zh': '出处'}},
                                 {'href': ORIGIN + path_for(lang, 'listing/'), 'text': {'en': 'The listing rules', 'zh': '收录规则'}},
                                 {'href': ORIGIN + path_for(lang, 'changes/'), 'text': {'en': 'Changes', 'zh': '动态'}}]}]}]}
            dd = page_text(rd, lang)
            pages.append((lang, f"chains/{r['id']}/", dict(common, page='prose', chains=[], doc=dd, wpage=True, wname=r['name']), dd['title'] + t['title_tail'], dd['desc'], None))
        pages.append((lang, 'method/', dict(common, page='method', chains=[], left_out=left_out, head=head, methods=method_versions), t['method_title'], '', None))
        pages.append((lang, 'about/', dict(common, page='about', chains=[]), t['about_title'], t['about_desc'], None))
        pages.append((lang, 'disclaimer/', dict(common, page='disclaimer', chains=[]), t['disc_title'], t['disc_desc'], None))
        for doc in tpages:
            d = json.loads(json.dumps(page_text(doc, lang), ensure_ascii=False).replace('{asof}', asof).replace('{top_n}', str(TOP_N)))
            if d.get('tool') == 'address':
                d = address_page(d, views, lang)
            # 0.7.39: a chain is its mark and its name wherever a page speaks of it: the headings that name their chains ("marks"),
            # and the lines of a list that open with a chain's name
            local = lambda v: (v['zh_name'] or v['name']) if lang == 'zh' else v['name']
            by_name, by_id = {local(v): v for v in views}, {v['id']: v for v in views}
            lead_chain = lambda x: by_name.get(re.split('[：:，,]', x, maxsplit=1)[0].strip()) if isinstance(x, str) else None
            for sec in d['sections']:
                if sec.get('marks'):
                    sec['marks'] = [{'id': v['id'], 'name': v['name'], 'icon': v['icon']} for i in sec['marks'] for v in views if v['id'] == i]
                for blk in sec['body']:
                    if blk.get('table'):  # a row about a chain that has left the table (taken out, or pending again) goes with it
                        blk['table']['rows'] = [row for row in blk['table']['rows'] if all(x['chain'] in by_id for x in row if isinstance(x, dict) and isinstance(x.get('chain'), str))]
                    for x in (x for row in (blk.get('table') or {}).get('rows', []) for x in row if isinstance(x, dict) and isinstance(x.get('chain'), str)):  # a chain of ours named by its id: its mark, its name, its page
                        x['chain'] = {'id': x['chain'], 'name': local(by_id[x['chain']]), 'icon': by_id[x['chain']]['icon'], 'own': True}
                    if isinstance(blk.get('list'), list):
                        blk['list'] = [{'text': x, 'src': [], 'chain': {k: lead_chain(x)[k] for k in ('id', 'name', 'icon')}} if lead_chain(x) else x for x in blk['list']]
                        # 0.7.43: a row's mark and name lead to the chain's page wherever it has one here (a layer 2 network without a page has none)
                        for x in blk['list']:
                            if isinstance(x, dict) and x.get('chain') and x['chain']['id'] in by_id:
                                x['chain'] = {**x['chain'], 'name': local(by_id[x['chain']['id']]), 'own': True}
            ld = None
            if d.get('faq'):  # a page of questions and answers: one Question per headed section (each has its own anchor)
                url = ORIGIN + path_for(lang, doc['slug'] + '/')
                item = lambda x: x if isinstance(x, str) else x['text']
                ans = lambda sec: ' '.join(((b['label'] + ('' if b['label'][-1] in '。，：；！？、' else ' ')) if b.get('label') and not b.get('faq') else '') + b['p'] if 'p' in b
                                           else ' '.join(map(item, b['list'])) if 'list' in b else table_text(b['table'], lang) if 'table' in b else b.get('note', '')
                                           for b in sec['body'] if 'links' not in b and (b.get('faq') or not any(x.get('faq') for x in sec['body']))).strip()
                ld = {'@context': 'https://schema.org', '@type': 'FAQPage', 'inLanguage': 'zh-Hans' if lang == 'zh' else 'en', 'url': url,
                      'mainEntity': [{'@type': 'Question', 'name': sec['h'], 'url': f"{url}#{sec['id']}",
                                      'acceptedAnswer': {'@type': 'Answer', 'text': ans(sec)}} for sec in d['sections'] if sec.get('h') and sec.get('faq', True)]}
            if d.get('qa'):  # an answer page (answer_pages): its question answered by its first paragraph, and the chains it lists
                url = ORIGIN + path_for(lang, doc['slug'] + '/')
                ld = [{'@context': 'https://schema.org', '@type': 'FAQPage', 'inLanguage': 'zh-Hans' if lang == 'zh' else 'en', 'url': url, 'dateModified': d['qa'].get('day') or asof,
                       'mainEntity': [{'@type': 'Question', 'name': d['qa']['q'], 'acceptedAnswer': {'@type': 'Answer', 'text': d['lede'], 'url': url}}, *(ld['mainEntity'] if ld else [])]}]  # 0.7.41: with the questions of its sections, when it has some (faq)
                if d['qa']['ids']:
                    by = {v['id']: v for v in views}
                    items = [{'@type': 'ListItem', 'position': i + 1, 'name': by[x]['zh_name'] or by[x]['name'] if lang == 'zh' else by[x]['name'],
                              'url': ORIGIN + path_for(lang, f'chains/{x}/')} for i, x in enumerate(d['qa']['ids'])]
                    ld.append({'@context': 'https://schema.org', '@type': 'ItemList', 'name': d['title'], 'url': url, 'numberOfItems': len(items), 'itemListElement': items})
                d = {k: x for k, x in d.items() if k not in ('qa', 'sf_ids')}
                d['sf_ids'] = doc.get('sf_ids', [])
            d['topic'] = bool(d.get('topic'))
            tab = d.pop('tab_en', '') if lang == 'en' else ''
            d.pop('tab_en', None)
            pages.append((lang, doc['slug'] + '/', dict(common, page='prose', chains=[], doc=d), (tab or d['title']) + t['title_tail'], d['desc'], ld))
        if att:  # quantum attention: X post counts by week, with the peaks
            url = ORIGIN + path_for(lang, 'attention/')
            ld = {'@context': 'https://schema.org', '@type': 'Dataset', 'name': t['att_title'].split(' · ')[0], 'description': t['att_desc'], 'url': url,
                  'inLanguage': 'zh-Hans' if lang == 'zh' else 'en', 'isAccessibleForFree': True, 'creator': {'@type': 'Person', 'name': embeds.HANDLE, 'url': embeds.AUTHOR_URL},
                  'temporalCoverage': f"{att['start']}/{att['end']}", 'dateModified': att['end'],
                  'distribution': [{'@type': 'DataDownload', 'encodingFormat': enc, 'contentUrl': ORIGIN + base + 'data/attention/' + f}
                                   for f, enc in (('x_weekly.csv', 'text/csv'), ('x_daily.csv', 'text/csv'), ('x_weekly.json', 'application/json'), ('x_daily.json', 'application/json'), ('chart.svg', 'image/svg+xml'))]}
            pages.append((lang, 'attention/', dict(common, page='attention', chains=[], att=page_text(att, lang), origin=ORIGIN),
                          t['att_title'], t['att_desc'], ld))
        pages.append((lang, 'milestones/', dict(common, page='milestones', chains=home['chains'], months=months, events=events, ahead=dict(STEPS.ahead(views, asof), nist=NIST_CURVES_END)), t['ms_title_t'], '', None))
        if people:
            uses, apart = designer_uses(views, people)
            pages.append((lang, 'designers/', dict(common, page='designers', chains=[], people=people, uses=uses, apart=apart, scatter=scatter, names=names), t['dz_title_t'], '', None))
            # 0.7.8 §6: one page per designer, at designers/<slug>/, with only what that page shows (the person, the
            # schemes and the chains using them), and its own link-preview card
            stage = {v['id']: (v['stage'], v['rank'] if v['rank'] is not None else 999) for v in views}
            cmap = {v['id']: {'id': v['id'], 'name': v['name'], 'zh_name': v['zh_name'], 'icon': v['icon'], 'stage': v['stage']} for v in views}
            mk = next(d for lg, rl, d, *_ in pages if lg == lang and rl == 'make/')
            slug_of = {x['n']: x['slug'] for x in people['people']}
            mk['dz'] = []  # /make/'s Designer style: each person's card data and the spellings its picker accepts
            for pp in people['people']:
                card = designer_card(pp, people, uses, stage)
                mk['dz'].append([card['n'], card['a'], card['slug'], card['g'], card['ids'], [v for v in pp['v'] + pp['s'] if v != pp['n']]])
                mine = [dict(a, team=[m['n'] for m in a['team']]) for a in person_algos(pp, people, uses)]
                via = {i: [a['std']['name'] if a['std'] else a['name'] for a in mine if any(u['id'] == i for u in uses.get(a['id'], []))] for i in card['ids']}
                pages.append((lang, f"designers/{pp['slug']}/", dict(common, page='designer', chains=[], card=card, algos=mine,
                              person={k: pp[k] for k in ('n', 'v', 'a', 'g', 'slug', 'z', 'zu')}, slugs={m: slug_of[m] for a in mine for m in a['team']}, used=[dict(cmap[i], via=via[i]) for i in card['ids']],
                              checked=people['checked']), t['dzp_title_t'](dz_title(pp, people)), '', None))
        if tl:
            pages.append((lang, 'official/', dict(common, page='official', chains=[], tl=tl), t['of_title_t'], '', None))
        for a in [a for a in archs if has_pictures(a)]:
            at = f"{REPO}/blob/main/archive/v/{a['version']}/"
            pages.append((lang, f"v/{a['version']}/", dict(common, page='archive', chains=[], arch=dict(a, **({'cards_at': at} if a['version'] in far else {}), **({} if SA.on_site(a['version']) else {'files_at': at})), latest=release['data_version'],
                                                         names=names, figs={n: f for f, n in CHART_IDS.items()}),
                          t['arch_title'].format(v='v' + a['version']) + t['title_tail'], '', None))
        if archs:
            pages.append((lang, 'verify/', dict(common, page='verify', chains=[], **verify_rows(archs)),
                          t['vf_title'] + t['title_tail'], '', None))
        pick = [{**{k: v[k] for k in ('id', 'name', 'zh_name', 'ticker', 'stage', 'rank')}, **{k: v[k] for k in ('aliases', 'pinyin') if v[k]}} for v in views]  # aliases, pinyin: the badge's chain list is searched as every other box
        ld = {'@context': 'https://schema.org', '@type': 'Dataset', 'name': t['brand'], 'description': t['data_desc'], 'url': ORIGIN + path_for(lang, 'data/'),
              'inLanguage': 'zh-Hans' if lang == 'zh' else 'en', 'isAccessibleForFree': True, 'license': embeds.DATA_LICENSE['url'],
              'creator': {'@type': 'Person', 'name': embeds.AUTHOR, 'alternateName': embeds.HANDLE, 'url': embeds.AUTHOR_URL},
              'dateModified': asof,  # the data date its citations give, as on the home page
              'distribution': [{'@type': 'DataDownload', 'encodingFormat': enc, 'contentUrl': ORIGIN + base + 'data/' + f}
                               for f, enc in (('chains.csv', 'text/csv'), ('chains.json', 'application/json'))]}
        pages.append((lang, 'data/', dict(common, page='data', chains=[], pick=pick, watch_n=len(watch), origin=ORIGIN, bw=[embed_widths(st) for st in range(6)]), t['data_title'], t['data_desc'], ld))
        # the words the chain picker on /x/ searches besides the name: ticker, other spellings, pinyin (only for chains with posts)
        xwords = {v['id']: [w for w in [v.get('ticker'), *(v.get('aliases') or []), *(v.get('pinyin') or [])] if w] for v in views if any(t['chain'] == v['id'] for t in xposts)}
        pages.append((lang, 'x/', dict(common, page='x', chains=[], names=names, xs=xs, xwords=xwords, steps=stream_chains(views, [{'id': t['chain'], 'x': 1} for t in xposts], lang),
                                       xposts=[dict({k: x for k, x in t.items() if k != 'bare'}, summary=one_lang(t['bare'], lang), relation=one_lang(t['relation'], lang)) for t in xposts]),
                      t['x_title'], '', None))
        # /changes/ always exists (with its RSS feed) and always holds the stream; each issue, a patrol's or a
        # release's corrections, is listed below with its own page, so a new patrol issue never replaces the stream
        pages.append((lang, 'changes/', dict(common, page='changes', chains=[], names=names, tickers={v['id']: v['ticker'] for v in views + watch if v.get('ticker')}, origin=ORIGIN, rel=rel, index=True, stream=(inline := stream_inline(streams[lang])), steps=stream_chains(views, inline, lang), stage90=stage90, flash=[f for f in flash if f['fresh'] and not f.get('old')],
                                             months=stream_months(kept[lang]), since=stream_since(hi90), from_day=inline[-1]['d'] if inline else '', stotal=[len(streams[lang]), sum(1 for e in streams[lang] if not e.get('x'))],
                                             feed=path_for(lang, 'changes/') + 'feed.xml'),
                      t['changes_title'], t['changes_desc'], None))
        for m, _ in stream_months(kept[lang]):
            rows = [e for e in kept[lang] if e['d'].startswith(m)]
            pages.append((lang, f'changes/{m}/', dict(common, page='changes', chains=[], month=m, months=stream_months(kept[lang]), stream=rows, steps=stream_chains(views, rows, lang), stage90=stage90,
                                                     names=names, origin=ORIGIN, feed=path_for(lang, 'changes/') + 'feed.xml'), '', t['changes_desc'], None))
    # what each page's share image and share text say (2026-12-16 design): the facts (share.facts) go into the page's data
    # ("sf"), where scripts/site/say.js words them for the share menu, and into the page's link-preview job with what only
    # the drawing needs, so the image and the text always say the same
    ctx = {'views': views, 'asof': asof, 'stage90': stage90, 'att': att, 'gov': gov}
    art = {}
    for lang, rel, d, *_ in pages:
        d['alt'] = path_for('zh' if lang == 'en' else 'en', rel)
        if d.get('wpage'):  # a chain pending listing is shared with the site's own card, never a stage card
            d['sf'], art[lang, rel] = {'t': 'removedc' if d.get('wname') else 'watchc', 'n': d.get('wname') or (d['chains'][0]['zh_name'] if lang == 'zh' and d['chains'][0]['zh_name'] else d['chains'][0]['name'])}, {}
        else:
            d['sf'], art[lang, rel] = S.facts(lang, rel, d, ctx)
        if d['page'] in ('make', 'compare'):  # the count that ends a chain's share text (the chain pages have it in their facts)
            d['up'] = S.up_of(views)
        if d['page'] == 'make':  # the plain line of each chain's share text, for the image maker only (not on the home page)
            d['sl'] = {v['id']: ln for v in views if (ln := S.line_of(v, lang))}
            d['hk'] = {v['id']: h for v in views if (h := S.hook_of(v, lang))}  # a chain whose own report goes further than its stage
            d['ns'] = {v['id']: 2 if v.get('gen_open') else 1 for v in views if v['category'] == 'native' and S.no_start(v)}  # not said to have signed so since its first block (share.py no_start)
            d['nw'] = {v['id']: nw for v in views if (nw := S.fresh_of(v, asof))}  # the freshest news of each chain, for the image maker's texts
        elif d['page'] in ('home', 'compare'):  # the share text of a list or a comparison leads with the newest news among them: the page's own language only
            d['nw'] = {v['id']: {'d': nw['d'], lang: nw[lang]} for v in views if (nw := S.fresh_of(v, asof))}
    for w in S.line_warnings(views):  # a share line that went stale or is missing: the share text uses the generic line meanwhile
        print('WARNING share-lines:', w)

    # 0.7.26: a source without its own words is named by its page's real title (data/source-titles.json), never by its address;
    # each page carries only the titles of the addresses it holds (the home page shows no source list and stays within its budget)
    src_titles = (load('data/source-titles.json') or {}).get('titles', {})
    for lang_, rel_, d_, *_ in pages:
        if rel_ == '' or not src_titles:
            continue
        blob = json.dumps(d_, ensure_ascii=False)
        st = {u: t for u, t in src_titles.items() if u in blob}
        if st:
            d_['srcT'] = st
    rendered = prerender([p[2] for p in pages])

    if out.exists():
        shutil.rmtree(out)
    (out / 'assets').mkdir(parents=True)
    for name, b in asset_src.items():
        (out / 'assets' / name).write_bytes(b)
    for og in OG_IMAGE.values():  # the share card, one per language
        shutil.copyfile(SITE_SRC / og, out / 'assets' / og)
    shutil.copytree(ICONS, out / 'assets' / 'icons', dirs_exist_ok=True)
    (out / 'assets' / 'fonts').mkdir()
    for name, b in {**font_files(), **{p.name: p.read_bytes() for p in FONT_DIR.glob('*-OFL.txt')}}.items():
        (out / 'assets' / 'fonts' / name).write_bytes(b)
    copy_archive(out, archs)
    for a in [a for a in archs if not has_pictures(a)]:
        for lang in ('en', 'zh'):
            dest = out / ('zh' if lang == 'zh' else '') / 'v' / a['version'] / 'index.html'
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(version_stub(lang, a['version'], path_for(lang, 'verify/')), encoding='utf-8')
    if chart_dl and has_pictures(cur):
        (out / 'charts').mkdir(exist_ok=True)
        for f in chart_dl:
            shutil.copyfile(ARCHIVE / cur['version'] / Path(f).name, out / f)
    # Google Search Console: its site verification file, copied as it is to the site root (a public token, not a secret; not in the sitemap)
    for f in SITE_SRC.glob('google*.html'):
        shutil.copyfile(f, out / f.name)
    # IndexNow: the key file sits next to the pages; .github/workflows/pages.yml pings IndexNow after each deploy.
    key = (SITE_SRC / 'indexnow-key.txt').read_text(encoding='utf-8').strip()
    (out / f'{key}.txt').write_text(key + '\n', encoding='utf-8')
    esc = lambda s: html.escape(s or '', quote=True)
    write_data_files(out, views, checked, release, base, bool(changes), tpages, att, asof, watch)
    write_llms_full(out, views, asof, release, base, watch)
    if att:
        write_attention_files(out, att)
    for k, name in (('people', 'nist-signature-people.json'), ('timeline', 'authority-timeline.json'), ('econ', 'token-economics.json')):
        if (ROOT / EXTRA[k]).exists():
            shutil.copyfile(ROOT / EXTRA[k], out / 'data' / name)
    if tl and tl.get('ladder'):
        shutil.copyfile(ROOT / DEADLINES, out / 'data' / 'authority-deadlines.json')
    llms = out / 'llms.txt'
    add = [f'- [{a}]({ORIGIN + base}{rel}): {b}' for ok, a, rel, b in (
        (people, 'Signature standards and designers', 'designers/', 'NIST\'s post-quantum signature standards with their status and date, the chains here that use each, and a name lookup in NIST\'s public record of signature submissions; data/nist-signature-people.json. Includes a chart of public key size against signature size for the schemes used or proposed on these chains: https://balance0014.github.io/post-quantum-blockchains/designers/#sig-sizes'),
        (tl, 'Government deadlines', 'official/', 'standards, deadlines and risk warnings from government documents to 2035; data/authority-timeline.json')) if ok]
    if add:
        llms.write_text(llms.read_text(encoding='utf-8').replace('\n## Data', '\n'.join(add) + '\n\n## Data', 1), encoding='utf-8')
    write_llms_zh(out, views, checked, release, base, asof, tpages, watch)
    if people:
        zh_llms = out / 'zh' / 'llms.txt'
        zh_add = (f'- [签名标准与设计者]({ORIGIN + base}zh/designers/)：NIST 的抗量子签名标准及其状态和日期、本站使用各标准的链，'
                  f'以及在 NIST 公开的签名提交记录中按姓名查找；data/nist-signature-people.json。'
                  f'含一张图，比较这些链在用或提议的方案的公钥大小和签名大小：https://balance0014.github.io/post-quantum-blockchains/zh/designers/#sig-sizes')
        zh_llms.write_text(zh_llms.read_text(encoding='utf-8').replace('\n## 数据', zh_add + '\n\n## 数据', 1), encoding='utf-8')
    write_embeds(out, views, checked, release, base, watch, removed)
    check_ranks(out)
    write_chart_files(out, views, months, checked)
    write_history_file(out, views, method_versions)
    write_x_posts_file(out, views, watch, x_community_doc())
    # /badges/ and /badges/zh/ hold only the image files; their index sends readers to the embed section of the data page
    for sub, l in (('badges', 'en'), ('badges/zh', 'zh')):
        to = path_for(l, 'data/') + '#embed'
        (out / sub / 'index.html').write_text(
            moved_page(l, to, esc(TEXT[l]["data_title"]), f'<a href="{to}">{esc(TEXT[l]["data_title"])}</a>'), encoding='utf-8')
    # 0.7.14: /use/ became the "Credit" section of the data page; the old address keeps working (noindex, out of the sitemap)
    for l in ('en', 'zh'):
        to = path_for(l, 'data/') + '#license'
        name = TEXT[l]['data_title']
        dest = out / ('zh' if l == 'zh' else '') / 'use' / 'index.html'
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(
            moved_page(l, to, esc(name), f'<a href="{to}">{esc(name)}</a>'), encoding='utf-8')
    # 0.7.45: a page per record of what a release corrected (changes/<date>/) told readers of our own work, not of a chain. The records stay in
    # data/changes/ on GitHub; the old addresses lead to /changes/ (noindex, out of the sitemap)
    for c in changes:
        for l in ('en', 'zh'):
            to, name = path_for(l, 'changes/'), TEXT[l]['changes_title']
            dest = out / ('zh' if l == 'zh' else '') / 'changes' / c['slug'] / 'index.html'
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(moved_page(l, to, esc(name), f'<a href="{to}">{esc(name)}</a>'), encoding='utf-8')
    # the withdrawn /notes/ addresses: one redirect page each, in both languages, to the edge case that replaced them
    # (noindex, left out of the sitemap; scripts/validate.py allows nothing else under /notes/)
    ec = next((d for d in tpages if d['slug'] == 'edge-cases'), None)
    for rel, target in NOTES_REDIRECTS.items():
        anchor = target.split('#')[1]
        if not ec or not any(sec['id'] == anchor for sec in ec['sections']):
            sys.exit(f'/{rel} redirects to /{target}, which does not exist (data/pages/edge-cases.json needs a section with id "{anchor}")')
        for l in ('en', 'zh'):
            to = path_for(l, target)
            name = next(sec['h'][l] for sec in ec['sections'] if sec['id'] == anchor)
            line = (f'这一页已撤下，内容见「难判的几条」：<a href="{to}">{esc(name)}</a>' if l == 'zh' else
                    f'This page has been withdrawn. See the edge case: <a href="{to}">{esc(name)}</a>')
            dest = out / ('zh' if l == 'zh' else '') / rel / 'index.html'
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(
                moved_page(l, to, esc(name), f'{line}'), encoding='utf-8')
    for rel, cid in CHAIN_REDIRECTS.items():
        v = next(x for x in views + watch if x['id'] == cid)
        for l in ('en', 'zh'):
            to, name = path_for(l, f'chains/{cid}/'), v['zh_name'] if l == 'zh' and v['zh_name'] else v['name']
            dest = out / ('zh' if l == 'zh' else '') / rel / 'index.html'
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(
                moved_page(l, to, esc(name), f'<a href="{to}">{esc(name)}</a>'), encoding='utf-8')
    # 0.7.46: /compare/<a>-vs-<b>/ is built for the 20 largest coins, in the order of their rank, so a day's ranks end addresses (27 December:
    # TON left, 19 pages in each language answered 404; two coins that swap places turn an address round). Every pair ever published
    # (data/og-published.json keeps their cards) leads on: to the pair as it is written today, or to /compare/ with the two coins chosen
    by, live = {v['id']: v for v in views}, {rel for l, rel, *_ in pages if l == 'en' and rel.startswith('compare/')}
    for a, b in sorted({tuple(m.group(1).split('-vs-')) for m in (re.fullmatch(r'en/compare/([a-z0-9-]+-vs-[a-z0-9-]+)\.png', x) for x in OGP.load()['cards']) if m}):
        if f'compare/{a}-vs-{b}/' in live:
            continue
        for l in ('en', 'zh'):
            two = [v['zh_name'] if l == 'zh' and v['zh_name'] else v['name'] for v in (by[a], by[b])] if a in by and b in by else []
            rel = f'compare/{b}-vs-{a}/' if f'compare/{b}-vs-{a}/' in live else 'compare/'
            to = path_for(l, rel) + (f'?c={a},{b}' if two and rel == 'compare/' else '')
            title = esc((f'{two[0]}和{two[1]}' if l == 'zh' else f'{two[0]} and {two[1]}') if two else ('并排比较' if l == 'zh' else 'Compare chains'))
            dest = out / ('zh' if l == 'zh' else '') / f'compare/{a}-vs-{b}' / 'index.html'
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(moved_page(l, to, title, f'<a href="{to}">{title}</a>', path_for(l, rel)), encoding='utf-8')
    # robots.txt: crawlers read it only at the domain root, so this copy documents the intent for this project path
    # and points to the sitemap; the root of balance0014.github.io is served by another repository.
    write_feeds(out, streams, base, names)
    (out / 'robots.txt').write_text(f'User-agent: *\nAllow: /\n\nSitemap: {ORIGIN + base}sitemap.xml\n', encoding='utf-8')
    (out / 'assets' / 'logo.svg').write_text(LOGO_SVG.replace(' class="logo"', ' xmlns="http://www.w3.org/2000/svg" width="32" height="32"')
                                             .replace(' aria-hidden="true" focusable="false"', '') + '\n', encoding='utf-8')
    shutil.copyfile(SITE_SRC / 'apple-touch-icon.png', out / 'assets' / 'apple-touch-icon.png')
    # 0.7.5: every page has its own link-preview card, drawn at deploy time by scripts/og_cards.py with the same drawer as
    # /make/ (scripts/site/cards.js) from the page's facts (d['sf'] above).
    # 12-10: each card sits at one fixed address for good (og/<lang>/<page>.png). scripts/og_cards.py adds ?v=<hash of the
    # drawn PNG> to og:image once it has drawn it, so a card's address changes only when its own pixels do (X and Telegram
    # then fetch it again), and GitHub Pages ignores the query, so every address ever shared keeps answering. Until 12-10 the
    # folder was a fingerprint of all cards and the code (og/<fp>/...): each deploy moved every card and the old addresses,
    # already cached by X, Telegram and LinkedIn, answered 404. data/og-published.json lists every card address published;
    # og_cards.py serves each one (a removed page's address gets its language's home card, a 12-10 og/<fp>/ address the
    # current card) and scripts/og_published.py checks it.
    og_jobs = [{'lang': lang, 'rel': rel, 'job': {'kind': 'page', 'size': 'og', 'path': rel, 'f': dict(d['sf'], **art[lang, rel])}} for lang, rel, d, *_ in pages if not d.get('wpage')]
    for j in og_jobs:
        j['file'] = f"og/{j['lang']}/{S.og_rel(j['rel'])}"
    # the news style's ready images (requirement §8): each fresh stage change or progress item, both languages, X and Telegram
    # sizes, at a fixed address (flash/<lang>/<chain>-<date>-<size>.png) that /changes/ links to
    by_id = {v['id']: v for v in views}
    og_jobs += [{'lang': lang, 'rel': f"flash/{f['slug']}-{z}/", 'job': {'kind': 'flash', 'size': z, 'path': f"chains/{f['id']}/", 'f': S.news_facts(f, by_id[f['id']], lang, S.up_of(views))},
                 'file': f"flash/{lang}/{f['slug']}-{z}.png"} for f in flash if f['fresh'] for lang in ('en', 'zh') for z in ('x', 'tg')]
    # 0.7.32: the post-quantum progress board, drawn with the day's data at every deploy, always at board/en.png and board/zh.png
    og_jobs += [{'lang': lang, 'rel': 'board/', 'job': {'kind': 'board', 'size': 'board', 'path': '', 'f': S.board_facts(views, lang, asof)}, 'file': f'board/{lang}.png'} for lang in ('en', 'zh')]
    og_files = {j['file'] for j in og_jobs}
    og_copies = OGP.copies(OGP.load(), {f for f in og_files if f.startswith('og/')})
    og_files |= {dst for dst, _ in og_copies}
    (out / 'og').mkdir(exist_ok=True)
    (out / 'og' / 'jobs.json').write_text(json.dumps({'jobs': og_jobs, 'copies': og_copies}, ensure_ascii=False), encoding='utf-8')

    def share_image(d, lang, rel):
        if d.get('wpage'):
            return 'assets/' + OG_IMAGE[lang]
        return f"og/{lang}/{S.og_rel(rel)}"

    def nm_of(d, lang):
        c = d['chains'][0]
        return c['zh_name'] if lang == 'zh' and c['zh_name'] else c['name']

    zh_errors = []
    for (lang, rel, d, title, desc, ld), r in zip(pages, rendered):
        t = TEXT[lang]
        other = 'zh' if lang == 'en' else 'en'
        fill_img = share_image(d, lang, rel)
        tool = (d.get('doc') or {}).get('tool')  # 0.7.31: a page with a tool: its own script, no analytics (a reader types an address there), the tool's hosts in its policy
        if not title:  # 0.7.5 pages: the page's own heading
            h1 = shown_text(re.search(r'<h1[^>]*>(.*?)</h1>', r['app'], re.S).group(1)).strip()
            title = h1 + (t['title_tail'].lstrip() if h1[-1:] in '。，：；！？、' else t['title_tail'])  # no space after full-width punctuation
        lead = page_lead(r['app'])
        if d['page'] == 'chain' and not d.get('wpage'):  # a chain page's description and structured data say what the page answers
            card = chain_card(r['app'], path_for(lang, rel))
            ld = chain_ld(d['chains'][0], nm_of(d, lang), lang, card, ORIGIN + path_for(lang, rel), ORIGIN + path_for(lang, ''))
        if lead:  # one source: the page's own intro, word for word (intros are short; search engines trim what they show)
            desc = lead
            # 0.7.30: an answer page whose first sentence is longer than a search result shows (sixteen coin names) has its own short description
            own = (d.get('doc') or {}).get('desc') if rel.strip('/') in ANSWER_SLUGS else None
            # 0.7.56: or whose whole sentences that fit are too few to say what the page is about ("No published method can break them": break what?)
            if own and (len(re.split(r'(?<=[.!?]) (?=[A-Z])|(?<=。)', lead)[0]) > DESC_MAX[lang] or (len(lead) > META_RANGE[lang][1] and len(fit_text(lead, META_RANGE[lang][1], lang)) < META_RANGE[lang][0])):
                desc = own
            if (d.get('doc') or {}).get('tool'):  # 0.7.41: a page that is a tool says what it does with what is typed; its intro is background
                desc = d['doc']['desc']
        elif d['page'] == 'chain' and d.get('wpage'):
            # 0.7.24: its description said "stage 5 … Yes, by default" from the template; 0.7.38: it said "has no stage yet" while the page
            # shows our reading of the public record, so it names that stage and says that it is not counted
            nw, st = nm_of(d, lang), d['chains'][0]['stage']
            desc = (f"{nw} 待收录（最近核对 {chain_date(d['chains'][0])}），还没有计入本站总数。按公开记录，它在阶段 {st}（0–5）：{STAGE_NAMES['zh'][st]}。本页列出依据，和收录前还缺什么。" if lang == 'zh' else
                    f"{nw} is pending listing (last checked {chain_date(d['chains'][0])}) and is not in our totals yet. By the public record it is at stage {st} on the 0–5 scale: {STAGE_NAMES['en'][st].lower()}. This page lists the evidence and what is still missing.")
        elif d['page'] == 'chain':
            desc = chain_desc(d['chains'][0], lang, card)
        # 12-10: X shows at most 200 characters of og:description and cuts the rest mid-word, so a longer intro gives its
        # whole sentences that fit (fit_text: a long first sentence is cut at a clause, never saying more than the intro)
        desc = own_description(lang, rel) or (fit_text(desc, OG_DESC_MAX, lang) if desc else '')
        if not desc:
            sys.exit(f'/{path_for(lang, rel)}: no description; mark the intro paragraph under its heading with data-desc in app.js')
        # each structured-data object in its own script element; a description in it is the page's
        lds = [dict(x, description=desc, **({'name': title} if x.get('name') == '' else {})) if 'description' in x else x
               for x in (ld if isinstance(ld, list) else [ld] if ld else [])]
        fill = {
            'fonts': fonts_css,
            'html_lang': 'zh-Hans' if lang == 'zh' else 'en', 'title': esc(title), 'og_title': esc(OG_TITLE[rel][lang] if rel in OG_TITLE else (d.get('doc') or {}).get('title') or title), 'meta_description': esc(meta_description(desc, lang, rel, asof)),
            'canonical': ORIGIN + path_for(lang, CANONICAL.get(rel, rel)), 'url_en': ORIGIN + path_for('en', CANONICAL.get(rel, rel)), 'url_zh': ORIGIN + path_for('zh', CANONICAL.get(rel, rel)), 'og_url': ORIGIN + path_for(lang, rel),
            'brand': esc(t['brand']), 'brand_h': esc(t['brand']).replace('Post-Quantum', '<span class="nw">Post-Quantum</span>').replace('抗量子区块链进度表', '<span class="nw">抗量子区块链</span><span class="nw">进度表</span>'), 'bn_w': ' bn-w' if lang == 'en' else '', 'words': WORDS if lang == 'zh' else '', 'og_locale': t['og_locale'], 'base': base, 'v': version, 'home': path_for(lang, ''),
            'alt': d['alt'], 'alt_lang': 'zh-Hans' if other == 'zh' else 'en', 'other_lang': t['other_lang'], 'other_s': f'<span class="lg-s" aria-hidden="true">{t["other_s"]}</span>' if t.get('other_s') else '',
            'other_lang_label': t['other_lang_label'], 'skip': esc(t['skip']), 'repo': REPO, 'gh': esc(t['gh']), 'star': esc(t['star']), 'star_t': esc(t['star_t']), 'check': esc(t['check']), 'menu': esc(t['menu']),
            'logo': LOGO_SVG, 'theme_label': esc(t['theme']), 
            'feed': ORIGIN + path_for(lang, 'changes/') + 'feed.xml', 'llms': ORIGIN + base + ('zh/' if lang == 'zh' else '') + 'llms.txt', 'feed_title': esc(t['feed_title']),
            'nav': r['nav'], 'mnav': r['mnav'], 'app': r['app'], 'foot': r['foot'], 'data': script_json({k: x for k, x in d.items() if k not in ('stream', 'steps') and not (k in ('changes', 'flash') and (d.get('month') or (d.get('page') == 'changes' and d.get('index'))))}),  # the stream is in the HTML; nothing in the browser draws it again, nor the rest of /changes/ (its corrections and images are markup)
            'jsonld': ''.join(f'<script type="application/ld+json">{script_json(x)}</script>' for x in lds),
            'analytics': CF_BEACON if args.analytics and not tool else '',
            'tool': TOOL_JS.replace('{src}', f'{base}assets/{tool}.js?v={version}') if tool else '',
            'og_type': 'article' if d['page'] == 'chain' else 'website', 'og_image': ORIGIN + base + fill_img,
            'og_alt': esc(r.get('alt') or title),  # what the page's share image says (say.js)
        }
        # the first screen's rules are inlined; the full stylesheet loads without blocking the first paint
        fill['css'] = '\x00css\x00'
        fill['sw'] = '' if args.no_sw else ('<script>if("serviceWorker"in navigator)addEventListener("load",function(){try{navigator.serviceWorker.register("' + base + 'sw.js").catch(function(){})}catch(e){}})</script>')
        fill['stray'] = STRAY_JS
        fill['fail'] = fail_script(json.dumps([t['fail_t'], t['fail_a'], t['fail_old']], ensure_ascii=False), base, None if tool else ('/zh/' if lang == 'zh' else '/') + rel)
        page = re.sub(r'\{\{(\w+)\}\}', lambda m: str(fill[m.group(1)]), page_tpl)
        crit = critical_css(css_by[lang], re.sub(r'<script\b.*?</script>', '', page[page.index('<body>'):], flags=re.S))
        sheet = f'{base}assets/style.css?v={version}'
        css = (f'<style>{crit}</style><link rel="preload" href="{sheet}" as="style" onload="this.onload=null;this.rel=\'stylesheet\'" onerror="pqE(\'css\',this.href)">'
               f'<noscript><link rel="stylesheet" href="{sheet}"></noscript>')
        page = page.replace('\x00css\x00', css)
        if d.get('wpage') or NOINDEX.match(rel):
            page = page.replace('<meta name="description"', '<meta name="robots" content="noindex, follow"><meta name="description"', 1)
        page = add_csp(page, args.analytics and not tool, TOOL_HOSTS.get(tool, ()))
        dest = out / ('zh' if lang == 'zh' else '') / rel / 'index.html'
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(page, encoding='utf-8')
        if lang == 'zh':
            zh_errors += [f'zh/{rel}: {e}' for e in zh_punctuation_errors(page)]
        tp = ZhText()
        tp.feed(page)
        tp.close()
        zh_errors += [f'{lang}/{rel}: banned word "{w}"' for w in banned_words(' '.join(tp.out))]

    # Dedicated share addresses for a chain section or the signature-size chart: X strips a #fragment, so the
    # preview image has to live on a crawlable path. The page names that image, then the browser opens the section.
    def write_share(lang, rel, title, desc, canon_rel, image_rel, dest_hash, alt, limits='', family=False):
        t = TEXT[lang]
        to = path_for(lang, canon_rel) + dest_hash
        canon = ORIGIN + path_for(lang, canon_rel)
        img = ORIGIN + base + image_rel
        page = (
            f'<!doctype html><html lang="{"zh-Hans" if lang == "zh" else "en"}"><head><meta charset="utf-8">'
            f'<meta name="viewport" content="width=device-width, initial-scale=1">'
            f'<title>{esc(title)}</title><meta name="description" content="{esc(desc)}">'
            f'<meta name="robots" content="noindex, follow"><link rel="canonical" href="{canon}">'
            f'<meta property="og:type" content="website"><meta property="og:site_name" content="{esc(t["brand"])}">'
            f'<meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(desc)}">'
            f'<meta property="og:url" content="{ORIGIN + path_for(lang, rel)}"><meta property="og:locale" content="{t["og_locale"]}">'
            f'<meta property="og:image" content="{img}"><meta property="og:image:type" content="image/png">'
            f'<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">'
            f'<meta property="og:image:alt" content="{esc(alt)}">'
            f'<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc(title)}">'
            f'<meta name="twitter:description" content="{esc(desc)}"><meta name="twitter:image" content="{img}">'
            f'<meta name="twitter:image:alt" content="{esc(alt)}">'
            f'{lead_on(to, family)}</head>'
            f'<body><p>{esc(desc)}</p><p><a href="{esc(to)}">{esc(title)}</a></p>'
            + (f'<details class="nt-d"><summary>{esc(LIMITS_H[lang])}</summary><p>{esc(limits)}</p></details>' if limits else '') +
            f'<footer class="site"><p>{esc(embeds.CREDIT_ZH if lang == "zh" else embeds.CREDIT_EN)}</p></footer></body></html>\n'
        )
        dest = out / ('zh' if lang == 'zh' else '') / rel / 'index.html'
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(add_csp(page, args.analytics), encoding='utf-8')
        if lang == 'zh':
            zh_errors.extend(f'zh/{rel}: {e}' for e in zh_punctuation_errors(page))

    share_jobs = []
    for lang in ('en', 'zh'):
        t = TEXT[lang]
        for v in views + watch:
            nm = v['zh_name'] if lang == 'zh' and v.get('zh_name') else v['name']
            if v.get('sig_sets'):
                rel = f"chains/{v['id']}/share/sigs/"
                f = S.sigs_facts(v, lang)
                # the share title says the finding, as the share text does (A17): how many sets, and whether any is live on mainnet
                k, sp = f['n'], ' ' if nm[-1].isascii() else ''
                title = (f'{nm}{sp}称主网已能用抗量子签名，我们还没核实到' if lang == 'zh' else f'{nm} says its mainnet has post-quantum signatures; not confirmed') if f.get('cl') else (f'{nm}{sp}用抗量子证明保护币，不用签名' if lang == 'zh' else f'{nm}: quantum-resistant proofs, not signatures') if SIG.proof_only(v) else (f"{nm}{sp}有 {k} 个抗量子签名参数集{'，主网还没启用' if f.get('nl') else ''}" if lang == 'zh'
                         else f"{nm}: {k} post-quantum signature parameter set{'' if k == 1 else 's'}{', not live on mainnet' if f.get('nl') else ''}")
                desc = (f"{nm}{' ' if nm[-1].isascii() else ''}的签名算法明细：每组参数、标准情况和出处。" if lang == 'zh' else f"{nm} signature algorithms: each parameter set, whether it is standard, and the source.")
                write_share(lang, rel, title, desc, f"chains/{v['id']}/", f"og/{lang}/{S.og_rel(rel)}", '#d-sigs', desc, limits_text(v, lang))
                share_jobs.append({'lang': lang, 'rel': rel, 'file': f"og/{lang}/{S.og_rel(rel)}",
                                   'job': {'kind': 'rows', 'size': 'og', 'path': rel, 'f': f,
                                           'rows': {'chain': v['id'], 'name': nm, 'ticker': v.get('ticker'), 'title': '签名算法明细' if lang == 'zh' else 'Signature algorithms',
                                                    'date': checked, 'kind': 'sigs', 'n': f['n'], 'std': f['std'], 'brk': None if f.get('nb') else f['brk'], 'sch': f['sch'],
                                                    'rows': S.sigs_rows(v, lang)}}})
            dated = [m for m in (v.get('timeline') or []) if m.get('date')]
            if dated:
                rel = f"chains/{v['id']}/share/progress/"
                f = S.prog_facts(v, lang)
                k = f['n']
                title = (f"{nm}{' ' if nm[-1].isascii() else ''}的抗量子进展：记下 {k} 步" + (f"，最近一步 {f['d']}" if f['d'] else '') if lang == 'zh'
                         else f"{nm}: {k} dated step{'' if k == 1 else 's'} toward quantum resistance" + (f", latest on {S._day(f['d'], 'en')}" if f['d'] else ''))
                desc = (f"{nm}{' ' if nm[-1].isascii() else ''}的抗量子进展：按日期记下的每一步和出处。" if lang == 'zh' else f"{nm} progress on quantum resistance: each dated step and its source.")
                write_share(lang, rel, title, desc, f"chains/{v['id']}/", f"og/{lang}/{S.og_rel(rel)}", '#d-prog', desc, limits_text(v, lang))
                share_jobs.append({'lang': lang, 'rel': rel, 'file': f"og/{lang}/{S.og_rel(rel)}",
                                   'job': {'kind': 'rows', 'size': 'og', 'path': rel, 'f': f,
                                           'rows': {'chain': v['id'], 'name': nm, 'ticker': v.get('ticker'), 'title': '进展' if lang == 'zh' else 'Progress',
                                                    'date': checked, 'kind': 'prog', 'n': f['n'], 'd': f['d'],
                                                    'rows': S.prog_rows(v, lang)}}})
        for rel, mode, to in (('designers/share/sizes/', 'main', '#sig-sizes'), ('designers/share/sizes-all/', 'all', '#v?sizes=all')) if scatter else ():
            title = '公钥和签名有多大' if lang == 'zh' else 'How large are the public key and the signature'
            desc = ('每组参数的公钥和签名字节数，画在一张图上。' if lang == 'zh' else 'Public-key and signature sizes of each parameter set, on one chart.')
            write_share(lang, rel, title, desc, 'designers/', f"og/{lang}/{S.og_rel(rel)}", to, desc, family=True)
            share_jobs.append({'lang': lang, 'rel': rel, 'file': f"og/{lang}/{S.og_rel(rel)}",
                               'job': {'kind': 'scatter', 'size': 'og', 'path': rel, 'f': S.scatter_facts(scatter, mode)}})
    # A4: a home chart's own share address, its preview image telling the chart's numbers; it opens the chart on the home page
    def ch_title(f, lang):
        zh = lang == 'zh'
        if f['t'] == 'stg':
            k, n = f['k'], f['n']
            return f'需要升级的 {n} 条主流区块链里，{k} 条的主网支持抗量子签名' if zh else f'{k} of the {n} major blockchains that need upgrading support quantum-resistant signatures on mainnet'
        if f['t'] == 'yrs':
            return f'{f["y"]} 年最多：{f["k"]} 条链用上抗量子签名（第一条在 {f["y0"]} 年）' if zh else f'{f["k"]} blockchains got post-quantum signatures in {f["y"]}, the busiest year (the first in {f["y0"]})'
        return f'{f["n"]} 条链在用、在试或提议了抗量子方案，{f["k"]} 条是{f["f"]}签名' if zh else f'Of the {f["n"]} blockchains that use, test or propose a post-quantum scheme, {f["k"]} have {f["f"].lower()} signatures'
    for lang in ('en', 'zh'):
        for cid, rel in S.CHART_PAGES:
            f, art = S.chart_facts(cid, views, lang, checked)
            if not f:
                continue
            tt = ch_title(f, lang)
            write_share(lang, rel, tt, tt + ('。' if lang == 'zh' else '.'), '', f"og/{lang}/{S.og_rel(rel)}", f'#{cid}', tt)
            share_jobs.append({'lang': lang, 'rel': rel, 'file': f"og/{lang}/{S.og_rel(rel)}", 'job': {'kind': 'page', 'size': 'og', 'path': rel, 'f': dict(f, **art)}})  # the image prints the chart's own address
    # A21: /chains/ itself (a reader who trims a chain's address) opens the chain list on the home page instead of a 404
    for lang in ('en', 'zh'):
        write_share(lang, 'chains/', '全部链' if lang == 'zh' else 'All chains',
                    '我们收录的每一条链，以及它们的抗量子进度。' if lang == 'zh' else 'Every chain we track and its progress on post-quantum signatures.',
                    '', f"og/{lang}/home.png", '#chains', '全部链' if lang == 'zh' else 'All chains')
    og_jobs += share_jobs
    og_files = {j['file'] for j in og_jobs}
    og_copies = OGP.copies(OGP.load(), {f for f in og_files if f.startswith('og/')})
    og_files |= {dst for dst, _ in og_copies}
    # a data version that keeps no pictures: the charts its share menus offer are drawn in the same run
    charts = {'charts': {'version': cur['version'], 'files': chart_dl}} if chart_dl and not has_pictures(cur) else {}
    og_files |= set(chart_dl) | set(seen_files())
    (out / 'og' / 'jobs.json').write_text(json.dumps({'jobs': og_jobs, 'copies': og_copies, 'seen': seen_files(), **charts}, ensure_ascii=False), encoding='utf-8')

    # 404 page (GitHub Pages serves /404.html for any missing path): the site header, a search that opens the table
    # filtered by the missing path's last word, and links back. Absolute links: it is served at any depth. It holds both
    # languages but shows one: Chinese under /zh/, English elsewhere (English when scripts are off).
    def nf_block(l):
        t, home = TEXT[l], path_for(l, '')
        return (f'<section class="nf-l" lang="{l}"{" hidden" if l == "zh" else ""}><h1>{esc(t["nf_h"])}</h1><p>{esc(t["nf_p"])}</p>'
                f'<form class="nf-q" action="{home}" role="search" data-home="{home}"><label class="sr" for="nfq-{l}">{esc(t["nf_search"])}</label>'
                f'<input id="nfq-{l}" name="q" type="search" placeholder="{esc(t["nf_search"])}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false">'
                f'<button class="btn primary" type="submit">{esc(t["nf_go"])}</button></form>'
                f'<p class="nf-r" role="status" aria-live="polite"></p>'
                f'<div class="row"><a class="btn" href="{home}#chains">{esc(t["nf_all"])}</a></div></section>')
    # the chains for the 404 search: the names it matches (as keysOf in app.js) and the text of hay() in app.js
    nf_data = json.dumps([{**{k: v[k] for k in ('id', 'name', 'zh_name', 'ticker', 'aliases', 'pinyin', 'rank', 'stage', 'category')}, 'icon': bool(v.get('icon')),
                           'h': search_hay(v)} for v in views + watch], ensure_ascii=False).replace('</', '<\\/')
    # the same chains for the search dialog on every page (Cmd+K; fdChains in scripts/site/app.js): the 404 page's records
    (out / 'assets' / 'find.json').write_text(json.dumps([{**r, 'rv': v.get('reviewed'), 'lt': ({'date': x['date'], **{k: (x.get('news') or {}).get(k) or x[k] for k in ('en', 'zh')}} if (x := (v.get('prog') or {}).get('last')) else None), **({'watch': True} if ((v.get('listing') or {}).get('status') == 'watch') else {})} for r, v in zip(json.loads(nf_data), views + watch)], ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    (out / 'assets' / 'news.json').write_text(json.dumps(news_index(views + watch, stream_upto(views, checked, release['date'])), ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    nf_text = json.dumps({l: {k: TEXT[l][k] for k in ('nf_none', 'nf_no', 'nf_why', 'nf_rules', 'nf_dym', 'nf_native', 'nf_hint', 'nf_tok', 'nf_token', 'nf_closed', 'nf_addr', 'ac_go')} for l in ('en', 'zh')}, ensure_ascii=False)
    t = TEXT['en']
    # The first paint never waits for an outside file (12-16: Google Fonts and style.css, both render-blocking, left a white
    # page for as long as either took): the first screen's rules are inline, the fonts never hold it (font_css,
    # as on every page) and the full stylesheet is preloaded; a stylesheet that fails is asked for again, then one line says so
    # 0.7.25: the site's own header (menu, language, theme, Star) and footer, taken from the home page of each language as built
    # above; the Chinese pair waits in a <template> (no repeated ids) and replaces the English one under /zh/
    def nf_chrome(l):
        h = (out / ('zh/index.html' if l == 'zh' else 'index.html')).read_text(encoding='utf-8')
        hd = re.sub(r'<a class="btn gh find[^"]*" id="hd-check".*?</a>', '', re.search(r'<header class="top">.*?</header>', h, re.S).group(0), flags=re.S)  # the page itself is a search
        ft = re.search(r'<footer class="site">.*?</footer>', h, re.S).group(0)
        return hd, ft
    (nf_hd, nf_ft), (zh_hd, zh_ft) = nf_chrome('en'), nf_chrome('zh')
    nf_main = f'<main id="main" tabindex="-1"><div class="wrap nf"><div class="code" aria-hidden="true">404</div>{nf_block("en")}{nf_block("zh")}</div></main>'
    nf_head = f'<a class="skip" href="#main">{esc(t["skip"])}</a>' + nf_hd + nf_main + nf_ft + f'<template id="nf-zh">{zh_hd}{zh_ft}</template>'
    nf_crit = critical_css(css_text, '<html><body>' + nf_hd + nf_main)
    nf_sheet = f'{base}assets/style.css?v={version}'
    nf_fail = ('location.pathname.indexOf(' + json.dumps(base + 'zh/') + ')===0?' + json.dumps([TEXT['zh']['fail_t'], TEXT['zh']['fail_a'], TEXT['zh']['fail_old']], ensure_ascii=False)
               + ':' + json.dumps([TEXT['en']['fail_t'], TEXT['en']['fail_a'], TEXT['en']['fail_old']], ensure_ascii=False))
    (out / '404.html').write_text(
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'
        '<meta name="color-scheme" content="dark"><meta name="robots" content="noindex"><meta name="theme-color" content="' + BAR['dark'] + '">'  # the theme's script first, as on page.html
        '<script>var t=null;try{t=localStorage.getItem("pq-theme")}catch(e){}t=t==="light"?"light":"dark";document.documentElement.setAttribute("data-theme",t);document.querySelector(\'meta[name="color-scheme"]\').content=t;if(t==="light")document.querySelector(\'meta[name="theme-color"]\').content="' + BAR['light'] + '"</script>'
        + STRAY_JS + fail_script(nf_fail, base, '/404/') +
        f'<title>{esc(t["nf_title"])}</title><link rel="icon" href="{base}assets/logo.svg" type="image/svg+xml">'
        + font_css(base) +
        f'<style>{nf_crit}</style><noscript><style>.nf-l[hidden]{{display:block!important}}</style></noscript><link rel="preload" href="{nf_sheet}" as="style" onload="this.onload=null;this.rel=\'stylesheet\'" onerror="pqE(\'css\',this.href)">'
        f'<noscript><link rel="stylesheet" href="{nf_sheet}"></noscript></head><body>'
        + nf_head +
        # under /zh/ the page switches to Chinese: the block, the title, the header and the document language
        f'<script>(function(){{if(location.pathname.indexOf({json.dumps(base + "zh/")})!==0)return;var s=document.querySelectorAll(".nf-l");'
        f's[0].hidden=true;s[1].hidden=false;document.documentElement.lang="zh-Hans";document.title={json.dumps(TEXT["zh"]["nf_title"])};'
        f'var z=document.getElementById("nf-zh").content;document.querySelector("header.top").replaceWith(z.querySelector("header"));document.querySelector("footer.site").replaceWith(z.querySelector("footer"));document.querySelector(".skip").textContent={json.dumps(TEXT["zh"]["skip"], ensure_ascii=False)};'
        f'}})()</script>'
        # the header and footer without app.js: menu groups, the theme switch and the phone's footer columns
        + '<script>' + NF_CHROME_JS.replace('$B', json.dumps(BAR)).replace('$T', json.dumps({'en': THEME_LAB['en'], 'zh': THEME_LAB['zh']}, ensure_ascii=False)) + '</script>'
        # The table reads its filters from the address hash; prefill the search with the missing path's last word. The search
        # matches as the table does (names, tickers, aliases, near misses, algorithms and labels): an exact name opens the
        # chain, any match opens the table filtered by it, and no match says so here with the closest names, as the home page does
        + '<script>' + SEARCH_JS.replace('</', '<\\/') + '</script>'
        + '<script>(function(){var K=' + json.dumps(tokens, ensure_ascii=False) + ',R=' + json.dumps(tok_reasons, ensure_ascii=False) + ',C=' + nf_data + ',X=' + nf_text + ',B=' + json.dumps(base) + ';' + NF_JS + '})()</script>'
        + (CF_BEACON if args.analytics else '') + '</body></html>\n', encoding='utf-8')
    nf404 = out / '404.html'
    nf404.write_text(add_csp(nf404.read_text(encoding='utf-8'), args.analytics), encoding='utf-8')

    # sitemap with language alternates. Each page's lastmod is the day its own words last changed (0.7.30, scripts/page_dates.py):
    # the day recorded in data/page-dates.json, so a rebuild, a release or new block heights move no date. A page whose change is
    # not recorded yet (scripts/page_dates.py --check, in the checks, says so) gives the data date
    urls, plain, ledger = [], [], PD.load()
    for lang, rel, d, *_ in pages:
        if not in_search(d, rel):
            continue
        page = path_for(lang, rel)[len(base):]
        alts = ''.join(f'<xhtml:link rel="alternate" hreflang="{h}" href="{ORIGIN + path_for(l, rel)}"/>'
                       for l, h in (('en', 'en'), ('zh', 'zh-Hans'), ('en', 'x-default')))  # as each page's own head says
        plain.append(ORIGIN + path_for(lang, rel))
        urls.append(
            f'<url><loc>{ORIGIN + path_for(lang, rel)}</loc><lastmod>{PD.lastmod(page, (out / page / "index.html").read_text(encoding="utf-8"), ledger, asof)}</lastmod>{alts}</url>')
    # sitemap.xml stays a plain urlset (the index at balance0014.github.io/sitemap.xml points to it, and an index cannot hold an index).
    # 0.7.25: the designers pages are in it too (0.7.18 had put them in a sitemap-designers.xml that no robots.txt or index named, so
    # crawlers never found them although the top menu links them)
    for name, group in (('sitemap.xml', urls),):
        (out / name).write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
                                'xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + '\n'.join(group) + '\n</urlset>\n', encoding='utf-8')
    # the same addresses as plain text, one a line (a form of sitemap Google reads too), under a name no search engine has met: Google had not
    # read sitemap.xml in three weeks. Named in no robots.txt until the SEO page hands it in (0.7.51)
    (out / 'pages.txt').write_text('\n'.join(plain) + '\n', encoding='utf-8')
    # beside the sitemap, the signature of each page's words: the next deploy compares it with its own and tells search engines
    # about the pages that differ, not about all of them (scripts/indexnow.py)
    if PD.LEDGER.exists():
        shutil.copyfile(PD.LEDGER, out / 'page-dates.json')
    # the marker pages (requirement §5): nothing but the analytics beacon, never indexed, never linked
    for mk in MARKERS:
        dest = out / '_' / mk / 'index.html'
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text('<!doctype html><html><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><title>.</title></head><body>'
                        + (ERR_MARKER if mk == 'err' else '') + (CF_BEACON if args.analytics else '') + '</body></html>\n', encoding='utf-8')
    # the service worker (scripts/site/sw.js), versioned with the build, or the one that removes it (--no-sw)
    sw_src = (SITE_SRC / ('sw-off.js' if args.no_sw else 'sw.js')).read_text(encoding='utf-8')
    (out / 'sw.js').write_text(sw_src.replace('__VERSION__', version), encoding='utf-8')
    write_checksums(out)
    link_errors = broken_internal_links(out, base, og_files)
    warnings = []
    if link_errors:
        warnings.append(f'{len(link_errors)} broken internal link(s):\n' + '\n'.join(sorted(set(link_errors))[:50]))
    if zh_errors:
        warnings.append(f'{len(zh_errors)} problem(s) in the built pages (half-width punctuation in Chinese, or banned words):\n'
                        + '\n'.join(sorted(set(zh_errors))))
    if warnings:
        report = '\n'.join(warnings)
        if not args.warn_page_checks:
            sys.exit(report)
        print('WARNING ' + report, file=sys.stderr)
    # every page's link preview (og:image and twitter:image) names a file that is in the built site (12-09): a chain whose
    # card is not archived for this data version falls back to the site card, never to nothing
    no_img = []
    for f in out.rglob('index.html'):
        h = f.read_text(encoding='utf-8')
        if 'http-equiv="refresh"' in h[:600]:  # a moved page's redirect stub: the page it forwards to carries the preview
            continue
        if f.relative_to(out).parts[0] == '_':  # a counting marker (_/made/ …): never linked or shared, nothing to preview
            continue
        for prop in ('property="og:image"', 'name="twitter:image"'):
            m = re.search(r'<meta ' + prop + r' content="([^"]*)"', h)
            rel_img = m and m.group(1).startswith(ORIGIN + base) and m.group(1)[len(ORIGIN + base):]
            if not rel_img or not ((out / rel_img).is_file() or rel_img in og_files):
                no_img.append(f'{f.relative_to(out)} {prop.split(chr(34))[1]}: {m.group(1) if m else "missing"}')
    if no_img:
        sys.exit('link preview image missing or not in the site:\n  ' + '\n  '.join(no_img[:10]))
    print(f'{len(pages)} pages, {len(views)} chains, written to {out.relative_to(ROOT) if out.is_relative_to(ROOT) else out}')


if __name__ == '__main__':
    sys.exit(main())
