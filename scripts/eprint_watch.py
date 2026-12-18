#!/usr/bin/env python3
"""Daily: did the IACR ePrint archive get a paper about a signature scheme the tracker follows? (patrol, 12-18)

Reads https://eprint.iacr.org/rss/rss.xml (the newest 100 papers, public) and lists the papers published in the last 4 days
whose title or abstract names ML-DSA, Dilithium, Falcon, FN-DSA, SLH-DSA, SPHINCS, XMSS, LMS, WOTS, Rainbow, UOV, MAYO,
SNOVA, HAWK or SQIsign. A paper that also says attack, forgery or key recovery is marked. A paper already listed is kept in
data/content-state.json (key "eprint") and not listed again. The list goes into the patrol's one issue for a person; nothing
on the site changes. NIST (FIPS 206, SP 800-208/230, the additional-signatures round) is already read by
scripts/official_watch.py (CSRC publication search and the NIST news feed), so it is not read twice here.

    python3 scripts/eprint_watch.py [--write] [--report e.md]

Exit status: 0 nothing new, 1 something new, 2 the feed could not be read (named on stderr and in the report).
"""
import argparse
import html
import json
import re
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

import patrol

ROOT = Path(__file__).resolve().parents[1]
STATE = ROOT / 'data' / 'content-state.json'
FEED = 'https://eprint.iacr.org/rss/rss.xml'
DAYS = 4
KEEP_DAYS = 30
SCHEME = re.compile(r'ML[-_ ]?DSA|Dilithium|Falcon|FN[-_ ]?DSA|SLH[-_ ]?DSA|SPHINCS\+?|XMSS|\bLMS\b|WOTS\+?|\bRainbow\b|\bUOV\b|\bMAYO\b|SNOVA|\bHAWK\b|SQIsign', re.I)
ATTACK = re.compile(r'\battack|forger(?:y|ies)|key[- ]recovery', re.I)


def parse(xml_text):
    """[{title, url, date (UTC datetime), text}] from the feed."""
    out = []
    for it in ET.fromstring(xml_text).iter('item'):
        try:
            date = parsedate_to_datetime(it.findtext('pubDate') or '').astimezone(timezone.utc).replace(tzinfo=None)
        except (TypeError, ValueError):
            continue
        out.append({'title': html.unescape((it.findtext('title') or '').strip()), 'url': (it.findtext('guid') or it.findtext('link') or '').strip(),
                    'date': date, 'text': html.unescape(it.findtext('description') or '')})
    return out


def find(papers, since, seen):
    """[(paper, schemes named, attack words)] published on or after `since` and not listed before."""
    out = []
    for p in papers:
        if p['date'] < since or p['url'] in seen:
            continue
        text = f"{p['title']}\n{p['text']}"
        names = sorted({re.sub(r'[_ ]', '-', m.group(0)) for m in SCHEME.finditer(text)}, key=str.lower)
        if names:
            out.append((p, names, sorted({m.group(0).lower() for m in ATTACK.finditer(text)})))
    return sorted(out, key=lambda x: x[0]['date'], reverse=True)


def report_text(found):
    lines = ['## New IACR ePrint papers naming a signature scheme we track', '',
             'Read the abstract. A paper that breaks or weakens a scheme or a parameter set a chain uses is a note on that chain '
             'under the inclusion habit; most are not. A paper is not a stage by itself: docs/stages.md decides.', '',
             '| Paper | Published | Names | Attack words |', '|---|---|---|---|']
    for p, names, attack in found:
        lines.append(f"| [{p['title'].replace('|', '/')}]({p['url']}) | {p['date']:%Y-%m-%d} | {', '.join(names)} | {', '.join(attack) or '-'} |")
    return '\n'.join(lines) + '\n'


def main(argv=None, today=None, fetch=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--write', action='store_true')
    ap.add_argument('--report')
    ap.add_argument('--state', default=str(STATE))
    args = ap.parse_args(argv)
    now = today or datetime.now(timezone.utc).replace(tzinfo=None)
    path = Path(args.state)
    doc = json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
    seen = dict(doc.get('eprint') or {})
    try:
        xml_text = fetch() if fetch else patrol.http(FEED, headers={'Accept': 'application/rss+xml, text/xml'})[0]
        papers = parse(xml_text)
        if not papers:
            raise ValueError('the feed has no items')
    except Exception as e:
        print(f'ePrint feed failed: {str(e)[:120]}', file=sys.stderr)
        if args.report:
            Path(args.report).write_text(f'The IACR ePrint feed could not be read this run ({str(e)[:120]}), so no paper was checked.\n', encoding='utf-8')
        return 2
    found = find(papers, now - timedelta(days=DAYS), seen)
    print(f'{len(papers)} papers in the feed, {len(found)} new naming a tracked scheme')
    for p, names, attack in found:
        print(f"NEW {p['url']} {p['date']:%Y-%m-%d} {p['title']} [{', '.join(names)}]{' ATTACK' if attack else ''}")
    if args.write:
        day = now.strftime('%Y-%m-%d')
        seen.update({p['url']: day for p, _, _ in found})
        cutoff = (now - timedelta(days=KEEP_DAYS)).strftime('%Y-%m-%d')
        doc['eprint'] = {u: d for u, d in seen.items() if d >= cutoff}
        path.write_text(json.dumps(doc, ensure_ascii=False, indent=1, sort_keys=True) + '\n', encoding='utf-8')
    if args.report and found:
        Path(args.report).write_text(report_text(found), encoding='utf-8')
    return 1 if found else 0


if __name__ == '__main__':
    sys.exit(main())
