"""Weekly watch for new official post-quantum documents, for the official timeline page.

  python3 scripts/official_watch.py [--report report.md]

Reads four public sources (tested 2026-12-02; data/authority-timeline.json lists the endpoints it tried under 'feeds'):
  - the Federal Register JSON API (presidential documents, FIPS approval notices)
  - the CSRC publication search page (NIST reports and standards, final and draft; CSRC has no feed, so the page is read)
  - the NIST news RSS feed (NIST announcements), titles about post-quantum cryptography
  - the pages under nist.gov/pqc (statements that appear in neither of the two above)
Anything dated on or after the day the timeline was last researched (its checked_at; earlier documents were
already weighed then) that is not on the timeline, not already a candidate and not dismissed is added to
data/authority-candidates.json for a person to review. Nothing here changes the page: a person checks each candidate
against the original, adds it to data/authority-timeline.json (with its Chinese labels) or moves its address to
'dismissed', and only then does it go live. A source that cannot be read is reported and skipped.
"""
import argparse
import html
import json
import re
import sys
import urllib.parse
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

from patrol import http

ROOT = Path(__file__).resolve().parents[1]
TIMELINE = ROOT / 'data' / 'authority-timeline.json'
CANDIDATES = ROOT / 'data' / 'authority-candidates.json'
TERMS = ('post-quantum', 'quantum-resistant')
# NIST news covers all of NIST's work; keep the titles about cryptography for a quantum era
QUANTUM = re.compile(r'post-quantum|quantum-resistant|quantum-safe|cryptograph', re.I)


def federal_register():
    out = []
    for term in TERMS:
        q = urllib.parse.urlencode({'conditions[term]': term, 'order': 'newest', 'per_page': 20,
                                    'fields[]': ['title', 'html_url', 'publication_date', 'agencies', 'type']}, doseq=True)
        body, _ = http('https://www.federalregister.gov/api/v1/documents.json?' + q)
        for d in json.loads(body).get('results', []):
            out.append({'date': d.get('publication_date'), 'title': d.get('title', '').strip(), 'url': d.get('html_url'),
                        'agency': ', '.join(a.get('name') or a.get('raw_name', '') for a in d.get('agencies') or []),
                        'kind': d.get('type')})
    return out


def csrc():
    out = []
    for status in ('Final', 'Draft'):
        q = urllib.parse.urlencode({'keywords-lg': 'post-quantum', 'sortBy-lg': 'releaseDate DESC', 'viewMode-lg': 'brief',
                                    'ipp-lg': 25, 'status-lg': status})
        page, _ = http('https://csrc.nist.gov/publications/search?' + q, headers={'Accept': 'text/html'})
        for row in re.findall(r'<tr id="result-\d+">(.*?)</tr>', page, re.S):
            link = re.search(r'<a href="(/pubs/[^"]+)" id="pub-title-link-\d+">(.*?)</a>', row, re.S)
            if not link:
                continue
            cell = lambda name: (re.search(rf'id="pub-{name}-\d+">(.*?)</td>', row, re.S) or [None, ''])[1]
            num = ' '.join(html.unescape(re.sub(r'<[^>]+>', '', cell(x))).strip() for x in ('series', 'number'))
            d = re.search(r'(\d{1,2})/(\d{1,2})/(\d{4})', re.sub(r'<[^>]+>', ' ', cell('release-date')))
            out.append({'date': f'{d[3]}-{int(d[1]):02d}-{int(d[2]):02d}' if d else None,
                        'title': f'{num}: {html.unescape(link[2]).strip()} ({status})', 'url': 'https://csrc.nist.gov' + link[1],
                        'agency': 'NIST', 'kind': status})
    return out


def nist_news():
    body, _ = http('https://www.nist.gov/news-events/news/rss.xml', headers={'Accept': 'application/rss+xml, text/xml'})
    out = []
    for it in ET.fromstring(body).iter('item'):
        title = (it.findtext('title') or '').strip()
        if not QUANTUM.search(title):
            continue
        try:
            d = datetime.strptime((it.findtext('pubDate') or '').strip()[:16], '%a, %d %b %Y').date().isoformat()
        except ValueError:
            d = None
        out.append({'date': d, 'title': title, 'url': (it.findtext('link') or '').strip(), 'agency': 'NIST', 'kind': 'news'})
    return out


def nist_pqc():
    """Statements NIST puts under nist.gov/pqc: neither the news feed nor the CSRC search has them (the statement of 3 December 2026 was found three weeks late)."""
    page, _ = http('https://www.nist.gov/pqc', headers={'Accept': 'text/html'})
    out = {}
    for path, title in re.findall(r'<a [^>]*href="(?:https://www\.nist\.gov)?(/pqc/[^"#?]+)"[^>]*>(.*?)</a>', page, re.S):
        title = ' '.join(html.unescape(re.sub(r'<[^>]+>', '', title)).split())
        if title and len(title) > len(out.get(path, '')):
            out[path] = title
    return [{'date': None, 'title': t, 'url': 'https://www.nist.gov' + p, 'agency': 'NIST', 'kind': 'statement'} for p, t in sorted(out.items())]


SOURCES = (('Federal Register API', federal_register), ('CSRC publication search', csrc), ('NIST news RSS', nist_news), ('NIST post-quantum page', nist_pqc))


def norm_url(u):
    return re.sub(r'^https?://(www\.)?', '', (u or '').strip()).rstrip('/').lower()


def norm_title(t):
    return re.sub(r'[^a-z0-9]+', ' ', (t or '').lower()).strip()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--report', help='write a Markdown summary here (for the weekly patrol pull request)')
    args = ap.parse_args()
    timeline = json.loads(TIMELINE.read_text(encoding='utf-8'))
    cand = json.loads(CANDIDATES.read_text(encoding='utf-8')) if CANDIDATES.exists() else {
        'about': 'New official documents the daily watch (scripts/official_watch.py) found, waiting to be checked against the original. '
                 'Nothing here is on the website. After checking a candidate against the original, add it to '
                 'data/authority-timeline.json (and its Chinese labels to data/authority-timeline-labels.json) or move its '
                 'url to dismissed, then delete it from candidates.',
        'checked_at': None, 'sources': {}, 'candidates': [], 'dismissed': []}
    known = set()
    for e in timeline['entries']:
        known.add(norm_url(e['url']))
        known.update(norm_url(u) for u in re.findall(r'https?://\S+', e.get('note', '')))
    known.update(norm_url(u['url']) for u in timeline.get('upcoming', []))
    known.update(norm_url(c['url']) for c in cand['candidates'])
    known.update(norm_url(u) for u in cand['dismissed'])
    titles = {norm_title(e['title']) for e in timeline['entries']}
    today = datetime.now(timezone.utc).date().isoformat()
    since = timeline['checked_at']
    new, status = [], {}
    for name, fn in SOURCES:
        try:
            found = fn()
            status[name] = f'read {len(found)} items'
        except Exception as e:  # one unreadable source must not stop the others
            status[name] = f'could not read: {e}'
            continue
        for x in found:
            if not x['url'] or norm_url(x['url']) in known or norm_title(x['title']) in titles or (x['date'] or '9999') < since:
                continue
            known.add(norm_url(x['url']))
            new.append(dict(x, source=name, found=today))
    cand['checked_at'] = today
    cand['sources'] = status
    cand['candidates'] = sorted(cand['candidates'] + new, key=lambda c: c.get('date') or '', reverse=True)
    CANDIDATES.write_text(json.dumps(cand, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    lines = ['## Official timeline: new documents to review', '',
             'Found by scripts/official_watch.py. None of these is on the website until a person checks it against the '
             'original and adds it to data/authority-timeline.json.', '']
    lines += [f'- {name}: {s}' for name, s in status.items()] + ['']
    lines += [f'- {c.get("date") or "no date"} · {c["agency"]} · [{c["title"]}]({c["url"]}) ({c["source"]})' for c in new] or ['No new documents this week.']
    if args.report and new:  # only new candidates go into the daily issue; source status is in the run log
        with open(args.report, 'a', encoding='utf-8') as f:
            f.write('\n' + '\n'.join(lines) + '\n')
    print('\n'.join(lines))
    return 0


if __name__ == '__main__':
    sys.exit(main())
