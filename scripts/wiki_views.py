"""Monthly page views of the Wikipedia articles on post-quantum cryptography (欠账总表 §6.6, 0.7.4): a second, plainer
line under the attention chart, for how much the general public looks the subject up. Wikimedia's public pageviews API
(no key), people only (agent=user), daily counts summed per month, complete months only. Writes data/attention/wiki_monthly.json.

  python3 -B scripts/wiki_views.py            # fetch and write
  python3 -B scripts/wiki_views.py --check    # exit 1 when the file is missing a complete month (for CI)
"""
import json
import os
import ssl
import sys
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'data' / 'attention' / 'wiki_monthly.json'
ARTICLES = [('en', 'Post-quantum_cryptography'), ('zh', '后量子密码学')]
API = 'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/{p}.wikipedia/all-access/user/{t}/daily/2015070100/{end}'
CTX = ssl.create_default_context(cafile='/etc/ssl/cert.pem') if os.path.exists('/etc/ssl/cert.pem') else ssl.create_default_context()  # as scripts/rank.py
UA = 'post-quantum-blockchains-data/1.0 (https://github.com/Balance0014/post-quantum-blockchains)'


def last_complete_month(today=None):
    t = today or date.today()
    y, m = (t.year, t.month - 1) if t.month > 1 else (t.year - 1, 12)
    return f'{y:04d}-{m:02d}'


def fetch(project, title, end):
    # daily counts summed per month: the API's monthly figure for a month just ended can lag far behind its days
    y, m = map(int, end.split('-'))
    last = (date(y + (m == 12), m % 12 + 1, 1) - date.resolution).strftime('%Y%m%d') + '00'
    url = API.format(p=project, t=urllib.parse.quote(title, safe=''), end=last)
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json'})
    with urllib.request.urlopen(req, timeout=60, context=CTX) as r:
        items = json.load(r)['items']
    out = {}
    for i in items:
        k = i['timestamp'][:4] + '-' + i['timestamp'][4:6]
        out[k] = out.get(k, 0) + i['views']
    return sorted([k, v] for k, v in out.items())


def main():
    end = last_complete_month()
    if '--check' in sys.argv:
        d = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {}
        bad = [a['title'] for a in d.get('articles', []) if not a['months'] or a['months'][-1][0] < end]
        if bad or not d:
            sys.exit(f'{OUT.name}: no data up to {end} for {", ".join(bad) or "any article"}; run python3 -B scripts/wiki_views.py')
        print(f'OK: {OUT.name} runs to {end}')
        return
    arts = []
    for project, title in ARTICLES:
        months = [x for x in fetch(project, title, end) if x[0] <= end]
        arts.append({'lang': project, 'title': title.replace('_', ' '), 'url': f'https://{project}.wikipedia.org/wiki/{urllib.parse.quote(title)}', 'months': months})
    doc = {'about': 'Monthly page views (people only, all devices) of the Wikipedia articles on post-quantum cryptography, from the Wikimedia pageviews API. Complete months only.',
           'source': 'https://wikimedia.org/api/rest_v1/ (metrics/pageviews/per-article, agent=user)', 'through': end, 'articles': arts}
    OUT.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'wrote {OUT.relative_to(ROOT)}: ' + ', '.join(f"{a['lang']} {len(a['months'])} months" for a in arts))


if __name__ == '__main__':
    main()
