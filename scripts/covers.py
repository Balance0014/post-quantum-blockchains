"""The covers of the topics (0.7.60): one drawing, 16:9, for each page that answers one question, shown on its card on /topics/ and at its head.

A cover is drawn from the data the page itself is written from, so a number on it cannot differ from the page. Its colours are the site's own
variables: it follows day and night. A page joins with one entry here, in the order the cards stand in; a topic without a cover stops the build.
%BASE% is the site's root, put in by the page (scripts/site/app.js)."""
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
W, H = 640, 360


def text(x, y, size, s, fill='var(--ink)', extra='', face='display', weight=600):
    return f'<text x="{x}" y="{y}" fill="{fill}" font-family="var(--f-{face})" font-size="{size}" font-weight="{weight}"{extra}>{s}</text>'


class Draw:
    """The parts every cover is made of; `key` keeps the ids of several covers on one page apart."""

    def __init__(self, key, views):
        self.key, self.by = key, {v['id']: v for v in views}

    def mark(self, cid, x, y, s, ring=''):
        """A chain's mark on a white disc: a dark mark stays readable at night."""
        r, mid = s / 2, f'{x + s / 2:g}" cy="{y + s / 2:g}'
        if not (ROOT / 'scripts/site/icons' / f'{cid}.png').exists():
            v = self.by.get(cid)
            if not v:
                sys.exit(f'cover {self.key}: no mark for {cid}')
            return f'<circle cx="{mid}" r="{r + 1.5:g}" fill="#fff" stroke="var(--line-2)" stroke-width="1.5"/>' + text(
                f'{x + r:g}', f'{y + r * 1.36:g}', f'{s * .5:g}', v['name'][0], '#1c1b25', ' text-anchor="middle"')
        return (f'<circle cx="{mid}" r="{r + 1.5:g}" fill="#fff" stroke="{ring or "var(--line-2)"}" stroke-width="{3 if ring else 1.5}"/>'
                f'<image href="%BASE%assets/icons/{cid}.png" x="{x:g}" y="{y:g}" width="{s:g}" height="{s:g}" clip-path="url(#c{self.key})"/>')

    def frame(self, body):
        k = self.key
        return (f'<svg class="tp-cv" viewBox="0 0 {W} {H}" aria-hidden="true" focusable="false"><defs><linearGradient id="g{k}" x1="0" y1="0" x2="1" y2="1">'
                '<stop offset="0" stop-color="var(--accent-soft)"/><stop offset="1" stop-color="var(--sunk)"/></linearGradient>'
                f'<pattern id="p{k}" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="var(--line-2)" opacity=".45"/></pattern>'
                f'<clipPath id="c{k}" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath></defs>'
                f'<rect width="{W}" height="{H}" fill="url(#g{k})"/><rect width="{W}" height="{H}" fill="url(#p{k})"/>{body}</svg>')


def the_list(d, views, lang):
    """The mark of every chain whose mainnet takes post-quantum signatures: opt-in, then by default, then those with no wallet confirmed."""
    can = sorted((v for v in views if v['stage'] >= 4), key=lambda v: (v['rank'] or 9999, v['name'].lower()))
    ids = [v['id'] for v in can if v['stage'] == 4 and v['rank']] + [v['id'] for v in can if v['stage'] == 5] + [v['id'] for v in can if v['stage'] == 4 and not v['rank']]
    cols = 7
    while math.ceil(len(ids) / cols) * 68 * 7 / cols > H - 20:
        cols += 1
    f, rows = 7 / cols, math.ceil(len(ids) / cols)
    dx, dy, s, out = 84 * f, 68 * f, 48 * f, ''
    top = (H - (rows * dy - (dy - s))) / 2
    for i, cid in enumerate(ids):
        r = i // cols
        n = min(cols, len(ids) - r * cols)
        out += d.mark(cid, round(W / 2 - (n * dx - (dx - s)) / 2 + (i % cols) * dx, 1), round(top + r * dy, 1), round(s, 1))
    return out


def threat(d, views, lang):
    """Of the bitcoin issued, the share whose public key is on chain: 200 dots, half a percent each."""
    m = re.search(r'\(([\d.]+)% of issued supply\)', d.by['bitcoin']['expo']['figure'])
    if not m:
        sys.exit('cover of quantum-threat: the share of issued bitcoin is not in the figure of data/chains.json (bitcoin, expo)')
    on = round(float(m[1]) * 2)
    dots = lambda a, b, look: f'<g {look}>' + ''.join(f'<circle cx="{218 + i // 10 * 20}" cy="{84 + i % 10 * 21.5:g}" r="6.4"/>' for i in range(a, b)) + '</g>'
    if 'public key' not in d.by['bitcoin']['expo']['en']:
        sys.exit('cover of quantum-threat: the share is no longer that of bitcoin with its public key exposed (data/chains.json, bitcoin, expo); say under the number what it is now')
    says = ('公钥已公开', '的比特币') if lang == 'zh' else ('of bitcoin:', 'public key', 'exposed')  # a number alone does not say of what
    return (d.mark('bitcoin', 62, 68, 96) + text(110, 212, 34, m[1] + '%', 'var(--accent-ink)', ' text-anchor="middle"')
            + ''.join(text(110, 246 + i * 29, 22, s, 'var(--ink-2)', ' text-anchor="middle"', 'body', 500) for i, s in enumerate(says))
            + dots(0, on, 'fill="var(--accent)"') + dots(on, 200, 'fill="var(--line-2)" opacity=".55"'))


def curve(d, views, lang):
    """Bitcoin's curve, y² = x³ + 7, and three of its points on one line."""
    X, Y = (lambda x: round(250 + x * 92, 1)), (lambda y: round(180 - y * 27, 1))
    xs = [-7 ** (1 / 3)] + [-1.9 + .1 * i for i in range(0, 52)]
    pts = [(x, math.sqrt(max(0, x ** 3 + 7))) for x in xs]
    # the third point where the line through two points of the curve meets it again
    a, b = (-1.75, math.sqrt(7 - 1.75 ** 3)), (.25, math.sqrt(7 + .25 ** 3))
    k = (b[1] - a[1]) / (b[0] - a[0])
    c = k * k - a[0] - b[0]
    line = lambda x: a[1] + k * (x - a[0])
    path = 'M' + 'L'.join(f'{X(x):g} {Y(y):g}' for x, y in pts[::-1] + [(x, -y) for x, y in pts[1:]])
    return (f'<path d="M0 180H{W}M250 0V{H}" stroke="var(--line-3)" opacity=".6"/><path d="{path}" fill="none" stroke="var(--accent)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'
            f'<path d="M{X(-2.7):g} {Y(line(-2.7)):g}L{X(4.1):g} {Y(line(4.1)):g}" stroke="var(--ink-2)" stroke-width="1.6" stroke-dasharray="6 7"/>'
            + ''.join(f'<circle cx="{X(x):g}" cy="{Y(y):g}" r="9" fill="var(--surface)" stroke="var(--ink)" stroke-width="3"/>' for x, y in (a, b, (c, line(c))))
            + d.mark('bitcoin', 470, 206, 96))


# where each network stands on the upper plane; the page's own table says which there are
L2_AT = {'l2-base': (300, 62), 'l2-arbitrum': (206, 88), 'l2-optimism': (394, 88), 'l2-zksync': (124, 114), 'l2-linea': (476, 114), 'l2-scroll': (300, 166)}


def layers(d, views, lang, page=None):
    """The layer 2 networks of the page's table on a plane above Ethereum's; ringed, the one whose holders can opt in."""
    nets = {r[0]['chain']['id'] for r in page['sections'][0]['body'][0]['table']['rows']}
    if nets != set(L2_AT):
        sys.exit(f'cover of ethereum-layer-2: its table lists {sorted(nets ^ set(L2_AT))} differently; give each network a place in L2_AT')
    plane = lambda y, fill, o: f'<path d="M320 {y - 78}L560 {y}L320 {y + 78}L80 {y}Z" fill="{fill}" fill-opacity="{o}" stroke="var(--accent)" stroke-width="1.5"/>'
    can = d.by.get('starknet', {}).get('stage', 0) >= 4
    return (plane(262, 'var(--surface)', .9) + d.mark('ethereum', 290, 252, 60)
            + '<path d="M80 262V134M560 262V134M320 340V212" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="4 6" opacity=".6"/>'
            + plane(134, 'var(--accent-soft)', .92) + ''.join(d.mark(i, x, y, 40) for i, (x, y) in L2_AT.items())
            + (d.mark('starknet', 300, 114, 40, 'var(--accent)') if can else ''))


def privacy(d, views, lang):
    """Two built with post-quantum signatures, then Zcash and Monero: a bar is post-quantum (purple) for all, some or none of a coin's addresses."""
    coins = json.loads((ROOT / 'data/privacy-coins.json').read_text(encoding='utf-8'))['coins']
    new, out = [c['id'] for c in coins if c['group'] == 'native'], ''
    for i, (cid, ws) in enumerate(zip([new[0], new[-1], 'zcash', 'monero'], ((90, 130, 80), (140, 70, 120), (70, 150, 100), (120, 90, 110)))):
        s, x = d.by[cid]['stage'], 196
        out += d.mark(cid, 112, 46 + i * 70, 48)
        for j, w in enumerate(ws):
            on = s == 5 or s == 4 and j == 0
            out += f'<rect x="{x}" y="{58 + i * 70}" width="{w}" height="24" rx="4" fill="var({"--accent" if on else "--line-3"})"/>'
            x += w + 14
    return out


def sizes(d, views, lang):
    """A public key and a signature together, Ed25519 beside ML-DSA-44, as two squares whose areas are in proportion."""
    rows = {p['name']: p['public_key_bytes'] + p['signature_bytes'] for p in json.loads((ROOT / 'data/signature-sizes.json').read_text(encoding='utf-8'))['parameters']}
    old, new, unit = rows['Ed25519'], rows['ML-DSA-44'], '字节' if lang == 'zh' else 'bytes'
    s = round(260 * math.sqrt(old / new), 1)
    return (f'<rect x="276" y="50" width="260" height="260" rx="8" fill="var(--s3)"/><rect x="104" y="{310 - s:g}" width="{s:g}" height="{s:g}" rx="4" fill="var(--ink-3)"/>'
            + ''.join(text(104, 72 + 24 * i, 17, w, 'var(--ink-2)', face='body', weight=400) for i, w in enumerate(['公钥 + 签名'] if lang == 'zh' else ['Public key', '+ signature']))
            + text(104, 216, 24, 'Ed25519') + text(104, 243, 17, f'{old:,} {unit}', 'var(--ink-3)', face='body', weight=400)
            + text(300, 98, 26, 'ML-DSA-44', 'var(--s3-ink)') + text(300, 127, 17, f'{new:,} {unit}', 'var(--s3-ink)', face='body', weight=400))


# every topic, in the order of the cards
COVERS = {
    'quantum-resistant-blockchains': the_list,
    'quantum-threat': threat,
    'did-ai-break-bitcoin': curve,
    'ethereum-layer-2': layers,
    'quantum-resistant-privacy-coins': privacy,
    'ml-dsa': sizes,
}


def cover(page, views):
    """{en, zh}: the cover of one topic."""
    slug = page['slug']
    if slug not in COVERS:
        sys.exit(f'answer page {slug}: a topic needs a cover: add one to COVERS in scripts/covers.py')
    fn = COVERS[slug]
    d = Draw(''.join(w[0] for w in slug.split('-')) + str(list(COVERS).index(slug)), views)
    return {lang: d.frame(fn(d, views, lang, page) if fn is layers else fn(d, views, lang)) for lang in ('en', 'zh')}
