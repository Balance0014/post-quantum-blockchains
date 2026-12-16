#!/usr/bin/env python3
"""How the site opens X (0.7.13): https://x.com/intent/post?text=<text only>&url=<page address>. X's older /intent/tweet address
sometimes ends on a login wall, an address inside the text is printed twice next to the one in url, and an address in its own
url value is more likely to get a preview card. This fails on any /intent/tweet or twitter.com share link left in the sources, the
docs, the data and (when a built site is given, as scripts/main_checks.sh does) every built page, and on the two ways the share
links in app.js put an address inside the text of X, Telegram or Reddit.

  python3 -B tests/test_share_links.py [built-site-folder]
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OLD = re.compile(r'(x|twitter)\.com/(intent/(tweet|post)\?[^"\'`\s]*|share\?)', re.I)
fails = []

roots = [ROOT / d for d in ('scripts', 'tests', 'docs', 'data', '.github')] + [p for p in ROOT.glob('*.md')] + [ROOT / 'README.md']
if len(sys.argv) > 1:
    roots.append(Path(sys.argv[1]))
for r in roots:
    files = [r] if r.is_file() else [p for p in r.rglob('*') if p.is_file()] if r.exists() else []
    for p in files:
        if 'node_modules' in p.parts or 'test-results' in p.parts or p.suffix in ('.png', '.jpg', '.gz', '.zip', '.woff2', '.ico') or p == Path(__file__).resolve():
            continue
        try:
            t = p.read_text(encoding='utf-8')
        except (UnicodeDecodeError, OSError):
            continue
        if 'intent/tweet' in t or 'twitter.com/intent' in t or re.search(r'twitter\.com/share', t):
            if not (p.name in ('share.spec.js', 'make.spec.js') and 'intent/tweet' in t and 'not.toMatch' in t):
                fails.append(f'{p.relative_to(ROOT) if ROOT in p.parents else p}: an old X share address (intent/tweet or twitter.com)')

app = (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8')
m = re.search(r'x: `(https://x\.com/intent/post\?[^`]*)`', app)
if not m or '?text=${Tt}&url=${U}' not in m.group(1):
    fails.append('app.js: the X link is not https://x.com/intent/post?text=<text>&url=<address>')
for mm in re.finditer(r'https://x\.com/intent/post\?text=\$\{([^}]*(?:\}[^`]*?)?)\}&url=', app):
    if 'land' in mm.group(1) and 'replace(land, "")' not in mm.group(1):
        fails.append('app.js: an X link with the address inside its text')
# the share text itself (the text of the link) never carries an address: shareURL's text is PQSay's, which has none
say = (ROOT / 'scripts/site/say.js').read_text(encoding='utf-8')
if re.search(r'https?://', re.sub(r'//.*', '', say.split('const PAGE')[0])) and 'intent' in say:
    fails.append('say.js: an address in the text that X, Telegram and Reddit are given')

if fails:
    sys.exit('\n'.join(fails))
print('share links ok')
