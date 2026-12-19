#!/usr/bin/env python3
"""Draw the deployment timeline and the algorithm map as SVG from the data files.

Standard library only, Python 3.9+. The timeline still reads data/projects.json (kept for
the older project list and the crypto-package skill). The algorithm map reads
data/chains.json and data/signature-sizes.json: every listed chain, including multivariate
schemes such as Raqcoin, and a log-log scatter of public-key versus signature bytes.
scripts/export.py writes them together with the tables, and scripts/validate.py and CI
fail when a committed chart no longer matches the data.

Run on its own to write only the charts:  python3 scripts/charts.py
"""
import json
import math
from datetime import date
from pathlib import Path
from xml.sax.saxutils import escape, quoteattr

ROOT = Path(__file__).resolve().parents[1]
REPO = 'github.com/Balance0014/post-quantum-blockchains'
TIMELINE = 'charts/deployment-timeline.svg'
ALGORITHMS = 'charts/algorithm-map.svg'

W, M = 960, 32  # canvas width and side margin, in px
FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"
BG, CARD, BORDER, RULE = '#fcfcfb', '#ffffff', '#e2e0d9', '#ecebe6'
INK, INK2, INK3 = '#0b0b0b', '#52514e', '#6e6c66'

# Scheme families keep the same colour in both charts. Unknown families take the next
# palette slot in order; validity proofs are grey because they don't sign transactions.
FAMILIES = {
    'lattice-based': ('Lattice-based', '#2a78d6'),
    'hash-based': ('Hash-based', '#eb6834'),
    'multivariate': ('Multivariate', '#1baf7a'),
}
MORE_COLOURS = ['#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948']
PROOFS = 'validity proofs'
GREY = '#8f8d86'
CLASSICAL = ('Classical reference', GREY)

# Deployment status, from darkest (fully deployed) to lightest.
STATUS = {
    'default': ('On by default on mainnet', '#2b3440'),
    'optin': ('Opt-in or demo on mainnet', '#9a978f'),
    'offmain': ('Not on mainnet yet', '#d6d3cb'),
}
NETWORK_LABEL = {'testnet': 'testnet', 'devnet': 'devnet', 'demo': 'demo', 'planned': 'planned'}

MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
          'September', 'October', 'November', 'December']


def read(name):
    return json.loads((ROOT / 'data' / name).read_text(encoding='utf-8'))


def long_date(iso):
    d = date.fromisoformat(iso)
    return f'{MONTHS[d.month - 1]} {d.day}, {d.year}'


# --- classification shared with the README summary -------------------------------------

def role(use):
    """'validity proofs' for proof systems, otherwise the scheme family."""
    return PROOFS if PROOFS[:-1] in use['scope'].lower() else use['family']


def status(project):
    """'default', 'optin' or 'offmain'.

    Not on mainnet: network_status isn't 'mainnet'. Opt-in or demo: every use other than a
    validity proof has 'opt-in' or 'demonstration' in its scope. Otherwise on by default.
    """
    if project['network_status'] != 'mainnet':
        return 'offmain'
    scopes = [u['scope'].lower() for u in project['crypto_uses'] if role(u) != PROOFS]
    if scopes and all('opt-in' in s or 'demonstration' in s for s in scopes):
        return 'optin'
    return 'default'


def status_tag(project):
    kind = status(project)
    if kind == 'offmain':
        return NETWORK_LABEL.get(project['network_status'], project['network_status']).upper()
    if kind == 'optin':
        scopes = ' '.join(u['scope'].lower() for u in project['crypto_uses'] if role(u) != PROOFS)
        return 'OPT-IN' if 'opt-in' in scopes else 'DEMO'
    return ''


def family_colours(projects):
    colours = {k: v for k, v in FAMILIES.items()}
    extra = sorted({u['family'] for p in projects for u in p['crypto_uses']} - set(colours))
    for i, fam in enumerate(extra):
        colours[fam] = (fam.replace('-', ' ').capitalize(), MORE_COLOURS[i % len(MORE_COLOURS)])
    colours[PROOFS] = ('Validity proofs', GREY)
    return colours


# --- text measurement (approximate Helvetica advance widths, per 1000 em) ---------------

_ADV = {}
for _chars, _w in [("'", 191), ('ijl', 222), ('|', 260), (' !,./:;I[\\]ft·', 278), ('()-`r', 333),
                   ('"', 355), ('*', 389), ('^', 469), ('Jckvxyzs', 500),
                   ('0123456789#$?L_abdeghnopqu–', 556), ('+<=>~', 584), ('FTZ', 611),
                   ('&ABEKPSVXY', 667), ('CDHNRUw', 722), ('GOQ', 778), ('Mm', 833), ('%', 889),
                   ('W', 944), ('—', 1000), ('@', 1015)]:
    for _c in _chars:
        _ADV[_c] = _w


def width(text, size, bold=False):
    """A slightly generous width estimate, so system UI fonts still fit."""
    units = sum(_ADV.get(c, 600) for c in text)
    return units * size / 1000 * (1.08 if bold else 1.0) * 1.06


def wrap(text, size, room, bold=False):
    lines, line = [], ''
    for word in text.split():
        trial = f'{line} {word}' if line else word
        if line and width(trial, size, bold) > room:
            lines.append(line)
            line = word
        else:
            line = trial
    return lines + [line] if line else lines


# --- SVG helpers -------------------------------------------------------------------------

def num(v):
    s = f'{v:.1f}'
    return s[:-2] if s.endswith('.0') else s


def text(x, y, s, size, fill, weight=None, anchor=None, spacing=None):
    attrs = f'x="{num(x)}" y="{num(y)}" font-size="{num(size)}" fill="{fill}"'
    if weight:
        attrs += f' font-weight="{weight}"'
    if anchor:
        attrs += f' text-anchor="{anchor}"'
    if spacing:
        attrs += f' letter-spacing="{spacing}"'
    return f'<text {attrs}>{escape(s)}</text>'


def rect(x, y, w, h, fill, rx=0, stroke=None, extra=''):
    attrs = f'x="{num(x)}" y="{num(y)}" width="{num(w)}" height="{num(h)}" fill="{fill}"'
    if rx:
        attrs += f' rx="{num(rx)}"'
    if stroke:
        attrs += f' stroke="{stroke}"'
    return f'<rect {attrs}{extra}/>'


def tint(hex_colour, amount):
    """Mix a colour with white; amount is the share of the colour."""
    rgb = [int(hex_colour[i:i + 2], 16) for i in (1, 3, 5)]
    return '#' + ''.join(f'{round(255 - (255 - c) * amount):02x}' for c in rgb)


def document(height, title, desc, body):
    head = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{num(height)}" '
            f'viewBox="0 0 {W} {num(height)}" font-family={quoteattr(FONT)} role="img" '
            f'aria-labelledby="title desc">\n'
            f'<title id="title">{escape(title)}</title>\n<desc id="desc">{escape(desc)}</desc>\n'
            + rect(0, 0, W, height, BG) + '\n')
    return head + '\n'.join(body) + '\n</svg>\n'


def header(out, title, subtitle, as_of):
    out.append(text(M, 48, title, 24, INK, weight=700))
    out.append(text(W - M, 48, 'Data as of ' + long_date(as_of), 13, INK2, anchor='end'))
    y = 76
    for line in wrap(subtitle, 14, W - 2 * M):
        out.append(text(M, y, line, 14, INK2))
        y += 20
    return y


def footer(out, y, source):
    out.append(f'<line x1="{M}" y1="{num(y)}" x2="{W - M}" y2="{num(y)}" stroke="{BORDER}"/>')
    out.append(text(M, y + 24, f'Drawn by scripts/charts.py from {source}. Data and chart: CC BY 4.0, credit Balance Zhao.', 12, INK3))
    out.append(text(M, y + 42, f'{REPO} · Balance Zhao (@balance0014)', 12, INK3))
    return y + 62


def legend(out, x, y, label, items):
    """items: (swatch_svg_function, text). Returns the y of the next line."""
    out.append(text(x, y, label, 12.5, INK3, weight=600))
    x += width(label, 12.5, True) + 12
    for draw, caption in items:
        if x + 18 + width(caption, 12.5) > W - M:
            x, y = M + width(label, 12.5, True) + 12, y + 22
        out.append(draw(x, y))
        out.append(text(x + 18, y, caption, 12.5, INK2))
        x += 18 + width(caption, 12.5) + 20
    return y + 22


def swatch(colour, stroke=None):
    return lambda x, y: rect(x, y - 10, 12, 12, colour, rx=2, stroke=stroke)


def bar_swatch(colour):
    return lambda x, y: rect(x + 4, y - 12, 5, 15, colour, rx=2)


# --- deployment timeline ---------------------------------------------------------------------

YEAR_COL = 124
GAP = 14
CARD_W = (W - 2 * M - YEAR_COL - GAP) / 2
PAD_L, PAD_R = 20, 14


def card_lines(p, colours):
    room = CARD_W - PAD_L - PAD_R
    fams = []
    for u in p['crypto_uses']:
        key = role(u)
        if key not in fams:
            fams.append(key)
    chips = len(fams) * 13
    return {
        'families': [colours[k][1] for k in fams],
        'crypto': wrap(p['chart_cryptography'], 14, room - chips),
        'agility': wrap(p['chart_agility'], 12.5, room),
        'note': wrap(p['chart_note'], 12.5, room),
        'chips': chips,
    }


def card_height(lines):
    return 14 + 26 + 20 + 22 + 19 * (len(lines['crypto']) - 1) + 20 * len(lines['agility']) \
        + 19 * len(lines['note']) - 6 + 14


def draw_card(out, x, y, h, p, lines):
    kind = status(p)
    out.append(rect(x, y, CARD_W, h, CARD, rx=8, stroke=BORDER))
    out.append(rect(x + 6, y + 10, 5, h - 20, STATUS[kind][1], rx=2.5))
    right = x + CARD_W - PAD_R
    # Name, ticker and consensus.
    by = y + 14 + 18
    out.append(f'<text x="{num(x + PAD_L)}" y="{num(by)}" font-size="16" fill="{INK}" font-weight="700">'
               f'{escape(p["name"])}<tspan dx="7" font-size="12" font-weight="400" fill="{INK3}" '
               f'letter-spacing="0.4">{escape(p["ticker"])}</tspan></text>')
    pill = width(p['consensus'], 11.5) + 18
    out.append(rect(right - pill, by - 14, pill, 20, '#f1f0ec', rx=10))
    out.append(text(right - pill / 2, by, p['consensus'], 11.5, INK2, anchor='middle'))
    # Milestone and, when not on by default, a status tag.
    by += 20
    out.append(text(x + PAD_L, by, p['timeline_milestone'], 12.5, INK3))
    tag = status_tag(p)
    if tag:
        tw = width(tag, 10.5, True) + 6 + 16
        fill, stroke = ('#ffffff', STATUS['optin'][1]) if kind == 'optin' else ('#f1f0ec', STATUS['offmain'][1])
        out.append(rect(right - tw, by - 13, tw, 18, fill, rx=9, stroke=stroke))
        out.append(text(right - tw / 2, by, tag, 10.5, INK2, weight=700, anchor='middle', spacing='0.6'))
    # Cryptography, with one square per scheme family or proof system.
    by += 22
    for i, colour in enumerate(lines['families']):
        out.append(rect(x + PAD_L + i * 13, by - 10, 9, 9, colour, rx=1.5))
    for i, line in enumerate(lines['crypto']):
        out.append(text(x + PAD_L + lines['chips'], by + 19 * i, line, 14, INK))
    by += 19 * (len(lines['crypto']) - 1)
    for line in lines['agility']:
        by += 20
        out.append(text(x + PAD_L, by, line, 12.5, INK2))
    for i, line in enumerate(lines['note']):
        by += 20 if i == 0 else 19
        out.append(text(x + PAD_L, by, line, 12.5, INK3))


def timeline(projects, as_of, colours):
    out = []
    y = header(out, 'Post-Quantum Blockchains · Deployment timeline',
               f'{len(projects)} projects, placed by the milestone year on each card: a chain launch, a later '
               'cryptographic upgrade or a public testnet. Consensus and cryptography are as of each '
               "entry's last review.", as_of)
    counts = {k: sum(status(p) == k for p in projects) for k in STATUS}
    y = legend(out, M, y + 12, 'Deployment', [(bar_swatch(STATUS[k][1]), f'{STATUS[k][0]} ({counts[k]})')
                                              for k in STATUS if counts[k]])
    used = []
    for p in projects:
        for u in p['crypto_uses']:
            if role(u) not in used:
                used.append(role(u))
    order = [k for k in colours if k in used]
    y = legend(out, M, y, 'Scheme family', [(swatch(colours[k][1]), colours[k][0]) for k in order])
    out.append(f'<line x1="{M}" y1="{num(y - 4)}" x2="{W - M}" y2="{num(y - 4)}" stroke="{BORDER}"/>')
    y += 18

    by_year = {}
    for p in projects:
        by_year.setdefault(p['timeline_year'], []).append(p)
    axis_x = M + 88
    axis_at = len(out)  # the axis goes under the year labels and cards
    dots = []
    for year in sorted(by_year):
        group = by_year[year]
        dots.append(y + 26)
        out.append(text(M, y + 32, str(year), 24, INK, weight=700))
        out.append(text(M, y + 52, f'{len(group)} project' + ('' if len(group) == 1 else 's'), 12.5, INK3))
        for start in range(0, len(group), 2):
            row = group[start:start + 2]
            lines = [card_lines(p, colours) for p in row]
            h = max(card_height(l) for l in lines)
            for i, (p, l) in enumerate(zip(row, lines)):
                draw_card(out, M + YEAR_COL + i * (CARD_W + GAP), y, h, p, l)
            y += h + 12
        y += 10
    axis = [f'<line x1="{axis_x}" y1="{num(dots[0])}" x2="{axis_x}" y2="{num(dots[-1])}" stroke="{BORDER}" stroke-width="2"/>']
    for d in dots:
        axis.append(f'<circle cx="{axis_x}" cy="{num(d)}" r="5" fill="{INK2}" stroke="{BG}" stroke-width="2"/>')
    out[axis_at:axis_at] = axis
    y = footer(out, y + 4, 'data/projects.json')
    desc = (f'Timeline of {len(projects)} blockchain projects by milestone year, with consensus, post-quantum '
            f'cryptography, crypto-agility and limits. ' + '; '.join(f'{counts[k]} {STATUS[k][0].lower()}' for k in STATUS if counts[k])
            + f'. Data as of {long_date(as_of)}.')
    return document(y, 'Post-quantum blockchain deployment timeline', desc, out)


# --- algorithm map ---------------------------------------------------------------------------

FAM_LABEL = {'lattice-based': 'Lattice-based', 'hash-based': 'Hash-based', 'multivariate': 'Multivariate', 'other': 'Other / not a signature'}
FAM_COLOUR = {'lattice-based': '#2a78d6', 'hash-based': '#eb6834', 'multivariate': '#1baf7a', 'other': GREY, 'classical': GREY}


def chain_families(chain):
    """NIST families named on the chain's signature table, else its algorithm text."""
    fams = []
    for row in chain.get('sig_sets') or []:
        f = row.get('family')
        key = 'lattice-based' if f == 'lattice' else 'hash-based' if f == 'hash' else f if f == 'multivariate' else 'other'
        if key not in fams:
            fams.append(key)
    if not fams:
        text = (chain.get('algo') or {}).get('en', '').lower()
        if any(w in text for w in ('ml-dsa', 'dilithium', 'falcon', 'lattice')):
            fams.append('lattice-based')
        if any(w in text for w in ('slh-dsa', 'sphincs', 'xmss', 'lms', 'hash')):
            fams.append('hash-based')
        if any(w in text for w in ('rainbow', 'uov', 'multivariate')):
            fams.append('multivariate')
    return fams or ['other']


def algorithm_map(chains, scatter, as_of):
    """Listed chains by scheme family, then a log-log scatter of public-key vs signature bytes."""
    import listing
    listed = [c for c in chains if not listing.is_watch(c)]
    out = []
    y = header(out, 'Post-Quantum Blockchains · Algorithm map',
               f'{len(listed)} listed chains, grouped by the signature families they use. '
               'The lower panel is a log-log scatter of public-key bytes against signature bytes.', as_of)
    y += 10
    groups = {k: [] for k in ('lattice-based', 'hash-based', 'multivariate', 'other')}
    for c in listed:
        for f in chain_families(c):
            groups[f].append(c)
    y = legend(out, M, y + 8, 'Family', [(swatch(FAM_COLOUR[k]), f'{FAM_LABEL[k]} ({len(groups[k])})') for k in groups if groups[k]])
    y += 8
    col_w = (W - 2 * M - 18) / 2
    cols_x = [M, M + col_w + 18]
    col_y = [y, y]
    for i, key in enumerate(('lattice-based', 'hash-based', 'multivariate', 'other')):
        names = [c['name'] for c in groups[key]]
        if not names:
            continue
        cx, cy = cols_x[i % 2], col_y[i % 2]
        lines = wrap(', '.join(names), 11, col_w - 16)
        h = 28 + 15 * len(lines)
        out.append(rect(cx, cy, col_w, h, tint(FAM_COLOUR[key], 0.10), rx=6))
        out.append(rect(cx, cy, 4, h, FAM_COLOUR[key], rx=2))
        out.append(text(cx + 12, cy + 18, f'{FAM_LABEL[key]} · {len(names)}', 13, INK, weight=700))
        for j, line in enumerate(lines):
            out.append(text(cx + 12, cy + 36 + 15 * j, line, 11, INK2))
        col_y[i % 2] += h + 10
    y = max(col_y) + 16

    pts = scatter['points']
    y += 10
    out.append(text(M, y, 'Public-key size vs signature size', 18, INK, weight=700))
    y += 20
    for line in wrap('Each point is one parameter set. Axes are logarithmic. Bubble size is the number of listed '
                     'chains that use the set. These are algorithm encodings, not transaction sizes. Falcon uses '
                     'the padded signature.', 13, W - 2 * M):
        out.append(text(M, y, line, 13, INK2))
        y += 18
    y = legend(out, M, y + 8, 'Family', [(swatch(FAM_COLOUR[k]), FAM_LABEL.get(k, 'Classical reference'))
                                        for k in ('lattice-based', 'hash-based', 'multivariate', 'classical')])
    xs = [p['pk'] for p in pts]
    ys = [p['sig'] for p in pts]
    xmin, xmax = math.log10(min(xs) * 0.7), math.log10(max(xs) * 1.4)
    ymin, ymax = math.log10(min(ys) * 0.7), math.log10(max(ys) * 1.4)
    left, right, top, plot_h = M + 48, W - M - 8, y + 8, 340
    bottom = top + plot_h

    def sx(v):
        return left + (math.log10(v) - xmin) / (xmax - xmin) * (right - left)

    def sy(v):
        return bottom - (math.log10(v) - ymin) / (ymax - ymin) * plot_h

    for e in range(math.ceil(xmin), math.floor(xmax) + 1):
        gx = sx(10 ** e)
        out.append(f'<line x1="{num(gx)}" y1="{num(top)}" x2="{num(gx)}" y2="{num(bottom)}" stroke="{RULE}"/>')
        tick = {0: '1', 1: '10', 2: '100', 3: '1k', 4: '10k', 5: '100k', 6: '1M', 7: '10M'}.get(e, f'1e{e}')
        out.append(text(gx, bottom + 16, tick, 11, INK3, anchor='middle'))
    for e in range(math.ceil(ymin), math.floor(ymax) + 1):
        gy = sy(10 ** e)
        out.append(f'<line x1="{num(left)}" y1="{num(gy)}" x2="{num(right)}" y2="{num(gy)}" stroke="{RULE}"/>')
        tick = {0: '1', 1: '10', 2: '100', 3: '1k', 4: '10k', 5: '100k', 6: '1M', 7: '10M'}.get(e, f'1e{e}')
        out.append(text(left - 6, gy + 4, tick, 11, INK3, anchor='end'))
    out.append(text((left + right) / 2, bottom + 34, 'Public key (bytes, log scale)', 12, INK3, anchor='middle'))
    out.append(text(M, top - 4, 'Signature (bytes, log)', 11, INK3))
    for p in pts:
        n = p['n_all']
        r = max(4.5, 3.5 + math.sqrt(max(n, 1)) * 2.2)
        colour = FAM_COLOUR.get(p['family'], GREY)
        out.append(f'<circle cx="{num(sx(p["pk"]))}" cy="{num(sy(p["sig"]))}" r="{num(r)}" fill="{colour}" fill-opacity="0.85">'
                   f'<title>{escape(p["name"])}: public key {p["pk"]:,} bytes, signature {p["sig"]:,} bytes, {n} chains</title></circle>')
        if p['id'] in ('mldsa44', 'raq-rb-16-72-8-48', 'ed25519', 'uovc'):
            out.append(text(sx(p['pk']) + r + 3, sy(p['sig']) + 4, p['name'], 10, INK2))
    y = bottom + 52
    raq = next((p for p in pts if p['id'] == 'raq-rb-16-72-8-48'), None)
    if raq:
        out.append(text(M, y, f'Raqcoin default Rainbow(16,72,8,48): public key {raq["pk"]:,} bytes, signature {raq["sig"]:,} bytes.', 12, INK2))
        y += 18
    y = footer(out, y + 8, 'data/chains.json and data/signature-sizes.json')
    desc = (f'Algorithm map of {len(listed)} listed chains by signature family, and a log-log scatter of '
            f'public-key versus signature sizes for {len(pts)} parameter sets. Data as of {long_date(as_of)}.')
    return document(y, 'Post-quantum blockchain algorithm map', desc, out)


def charts():
    import listing
    import sig_scatter
    projects = listing.listed_projects(read('projects.json')['projects'], read('chains.json')['chains'])  # timeline still uses the older project list
    chains = read('chains.json')['chains']
    sizes = read('signature-sizes.json')
    colours = family_colours(projects)
    as_of = max(p['last_reviewed'] for p in projects)
    listed = [c for c in chains if not listing.is_watch(c)]
    chain_asof = max(c['last_reviewed'] for c in listed)
    both = max([as_of, chain_asof, sizes['snapshot_date']])
    return {
        TIMELINE: timeline(projects, as_of, colours),
        ALGORITHMS: algorithm_map(chains, sig_scatter.payload(), both),
    }


if __name__ == '__main__':
    for relative, svg in charts().items():
        (ROOT / relative).parent.mkdir(exist_ok=True)
        (ROOT / relative).write_text(svg, encoding='utf-8')
        print(relative)
