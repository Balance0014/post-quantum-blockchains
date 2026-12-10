#!/usr/bin/env python3
"""scripts/og_published.py: every link-preview card address the site has published keeps answering (12-10), and the
check fails when one stops. A small site is built by hand in a temporary folder, then a published address is removed
(the planted fault) in each of the two places it can go missing: the plan before the cards are drawn, and the files."""
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
import og_published as OGP  # noqa: E402

PNG = b'\x89PNG\r\n\x1a\n' + b'\0' * 32
LEDGER = {'about': '', 'legacy': {'a7ad5ce441': {'run': 1, 'until': '2027-01-09'}, '0123456789': {'run': 2, 'until': '2026-12-01'}},
          'legacy_cards': ['en/home.png', 'zh/home.png', 'en/about.png', 'en/gone.png'],
          'cards': {'en/home.png': '2026-12-10', 'zh/home.png': '2026-12-10', 'en/about.png': '2026-12-10', 'en/gone.png': '2026-12-10',
                    'en/later.png': '2026-12-11'}}
DAY = '2026-12-11'
fails = []


def expect(ok, what):
    if not ok:
        fails.append(what)


def page(site, rel, card):
    p = site / rel / 'index.html'
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(f'<meta property="og:image" content="https://x.test/b/{card}?v=0123456789">'
                 f'<meta name="twitter:image" content="https://x.test/b/{card}?v=0123456789">', encoding='utf-8')


# the addresses: 5 cards, plus the unexpired 12-10 folder with the 4 cards it published (the expired one is left out, and
# a card recorded later is not added to an old folder)
need = OGP.addresses(LEDGER, DAY)
expect(len(need) == 9 and 'og/a7ad5ce441/en/about.png' in need and 'og/a7ad5ce441/en/later.png' not in need
       and not any('0123456789' in a for a in need), f'addresses: {need}')
# what is not drawn gets a copy: a gone page serves its language's home card, a legacy address the current card
drawn = {'og/en/home.png', 'og/zh/home.png', 'og/en/about.png', 'og/en/new.png'}
cp = dict(OGP.copies(LEDGER, drawn, DAY))
expect(cp.get('og/en/gone.png') == 'og/en/home.png' and cp.get('og/en/later.png') == 'og/en/home.png', f'a gone page: {cp.get("og/en/gone.png")}')
expect(cp.get('og/a7ad5ce441/en/about.png') == 'og/en/about.png', 'a legacy address serves the current card')
expect(cp.get('og/a7ad5ce441/en/gone.png') == 'og/en/home.png', 'a legacy address of a gone page serves the home card')
expect('og/en/about.png' not in cp, 'a drawn card is not copied')

with tempfile.TemporaryDirectory() as tmp:
    site = Path(tmp)
    page(site, '', 'og/en/home.png')
    page(site, 'zh', 'og/zh/home.png')
    page(site, 'about', 'og/en/about.png')
    page(site, 'new', 'og/en/new.png')
    (site / 'og').mkdir()
    jobs = [{'file': f} for f in sorted(drawn)]
    (site / 'og' / 'jobs.json').write_text(json.dumps({'jobs': jobs, 'copies': OGP.copies(LEDGER, drawn, DAY)}), encoding='utf-8')
    bad, new = OGP.check(site, LEDGER, DAY)
    expect(bad == [] and new == ['og/en/new.png'], f'the plan: {bad} {new}')
    # planted fault 1: the build forgets to copy one published address
    (site / 'og' / 'jobs.json').write_text(json.dumps({'jobs': jobs, 'copies': OGP.copies(LEDGER, drawn, DAY)[1:]}), encoding='utf-8')
    bad, _ = OGP.check(site, LEDGER, DAY)
    expect(len(bad) == 1 and 'neither draws nor copies' in bad[0], f'a missing copy in the plan is caught: {bad}')
    # the drawn site: every address a PNG file
    (site / 'og' / 'jobs.json').unlink()
    for f in drawn:
        (site / f).parent.mkdir(parents=True, exist_ok=True)
        (site / f).write_bytes(PNG)
    for dst, src in OGP.copies(LEDGER, drawn, DAY):
        (site / dst).parent.mkdir(parents=True, exist_ok=True)
        (site / dst).write_bytes((site / src).read_bytes())
    bad, _ = OGP.check(site, LEDGER, DAY)
    expect(bad == [], f'the drawn site: {bad}')
    # planted fault 2: one published address removed from the site
    (site / 'og/a7ad5ce441/en/about.png').unlink()
    bad, _ = OGP.check(site, LEDGER, DAY)
    expect(bad == ['og/a7ad5ce441/en/about.png: published, but missing in this build'], f'a removed file is caught: {bad}')
    # planted fault 3: one replaced by something that is not an image
    (site / 'og/en/gone.png').write_text('<!doctype html>', encoding='utf-8')
    bad, _ = OGP.check(site, LEDGER, DAY)
    expect(any(b.startswith('og/en/gone.png: published, but not a PNG') for b in bad), f'a non-image is caught: {bad}')
    # recording adds the new page's card and keeps every old one
    lp = site / 'ledger.json'
    lp.write_text(json.dumps(LEDGER), encoding='utf-8')
    added = OGP.record(site, lp)
    after = json.loads(lp.read_text(encoding='utf-8'))
    expect(added == ['og/en/new.png'] and set(after['cards']) == set(LEDGER['cards']) | {'en/new.png'}
           and after['legacy_cards'] == LEDGER['legacy_cards'], f'record: {added}')

# the real list: today's six 12-10 folders and every card they named
real = OGP.load()
expect(len(real['legacy']) == 6 and all(e['until'] >= '2027-01-09' for e in real['legacy'].values()), 'the six 12-10 folders kept 30 days')
expect(len(real['legacy_cards']) == 788 and set(real['legacy_cards']) <= set(real['cards']), 'the 788 cards the 12-10 deploys named, all recorded')

if fails:
    sys.exit('og_published: ' + '; '.join(fails))
print('og_published: ok (9 addresses, copies, 3 planted faults caught, record, the real list)')
