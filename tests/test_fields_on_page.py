"""Every sentence the data has for a reader stands on the chain's page, or tests/fields_not_on_page.json says why not.

0.7.45 took whole blocks off the chain pages while the data kept them, among them the limits found on each chain (`note`, 140 chains):
"anyone can spend them", "the project contradicts itself". No check noticed. Here each field with an English and a Chinese text, in
data/chains.json and data/holders.json, is looked for on the page of its chain, in both languages. A field that is missing on more chains
than the register allows fails; so does a register entry nobody needs any more. Whoever takes a field off the page writes the reason there.
Six fields move with no edit of theirs: a block leaves a page after some days, a word of the network state stands on it one day and not the
next, every post adds an entry. A patrol of 28 December failed on such a count. These have a share of their entries as the limit (`share`)
instead of a number (`missing`): new entries never fail it, a block that disappears does."""
import collections
import html
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import again as AGAIN  # noqa: E402
REGISTER = ROOT / 'tests/fields_not_on_page.json'
MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec'
DATES = re.compile(r'\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日|\d{4}-\d{2}-\d{2}'
                   rf'|\b\d{{1,2}} (?:{MONTHS})\.? \d{{4}}|\b(?:{MONTHS})\.? \d{{1,2}}, \d{{4}}')


def flat(text):
    """The words alone: a page writes the same day in its own way, and breaks lines where it likes."""
    return re.sub(r'[\s\u200b\u2060]+', '', DATES.sub('', text)).rstrip('。.;；').lower()


def words(page):
    page = re.sub(r'<script.*?</script>|<style.*?</style>', '', page, flags=re.S)
    tips = ' '.join(re.findall(r'data-(?:tip|def)="([^"]+)"', page))  # a note the reader opens with a press
    return flat(html.unescape(re.sub(r'<[^>]+>', '', page))) + '|' + flat(html.unescape(tips))


def texts(x, path):
    if isinstance(x, dict):
        if isinstance(x.get('en'), str) and isinstance(x.get('zh'), str):
            yield path, x
            return
        for k, v in x.items():
            yield from texts(v, f'{path}.{k}')
    elif isinstance(x, list):
        for v in x:
            yield from texts(v, path + '[]')


def missing(site):
    """{field: [chains whose page lacks it, in either language]}, and {field: how many entries there are}."""
    chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
    holders = json.loads((ROOT / 'data/holders.json').read_text(encoding='utf-8'))
    out, fields = collections.defaultdict(list), collections.Counter()
    for c in chains:
        page = {lang: words((site / d / 'chains' / c['id'] / 'index.html').read_text(encoding='utf-8')) for lang, d in (('en', ''), ('zh', 'zh'))}
        for path, x in [*texts(c, 'chains'), *texts(holders.get(c['id'], {}), 'holders')]:
            fields[path] += 1
            # the audit's sentence, also a field of its own and looked for as such, is left out of the note that repeats it (0.7.60)
            once = {lang: x[lang].replace((c.get('audit') or {}).get(lang) or '\0', '') if path in ('chains.note', 'chains.four.watch') else x[lang] for lang in page}
            if path == 'chains.x_talk[].summary':  # beside the writer's name and role the sentence stands without them (0.7.61)
                once = next(AGAIN.bare(t, (c['name'], c.get('zh_name') or '')) for t in c['x_talk'] if t['summary'] is x)
            if path == 'chains.milestones[].status':  # what the sentence of the row says already is left out of its state (scripts/again.py)
                m = next(m for m in c['milestones'] if m.get('status') is x)
                once = AGAIN.rest({**m, 'en': m['name']})['status'] or {'en': '', 'zh': ''}
            if not all(flat(once[lang]) in page[lang] for lang in page):
                out[path].append(c['id'])
    return out, fields


def faults(found, fields, register):
    bad = []
    for path, ids in sorted(found.items()):
        r = register.get(path)
        if not r:
            bad.append(f'{path}: in the data and not on the page of {len(ids)} chains ({", ".join(ids[:5])}); show it, or write in {REGISTER.name} why not')
        elif 'share' in r:
            if len(ids) > r['share'] * fields[path]:
                bad.append(f'{path}: not on the page for {len(ids)} of {fields[path]} entries, the register allows a share of {r["share"]}')
        elif len(ids) > r['missing']:
            bad.append(f'{path}: not on the page {len(ids)} times, the register allows {r["missing"]}')
    for path, r in register.items():
        if len(r.get('why', '')) < 20:
            bad.append(f'{path}: the register gives no reason')
        if ('share' in r) == ('missing' in r):
            bad.append(f'{path}: the register needs either `missing` or `share`')
        if path in fields and not found.get(path) and 'share' not in r:
            bad.append(f'{path}: is on every page now; take it out of the register')
    return bad


class FieldsOnPage(unittest.TestCase):
    def test_what_the_data_says_is_on_the_page_or_registered(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = os.environ.get('PQ_SITE')
            if not site:
                site = tmp + '/site'
                subprocess.run([sys.executable, str(ROOT / 'scripts/build_site.py'), '--out', site, '--base', '/post-quantum-blockchains/'], check=True, capture_output=True)
            found, fields = missing(Path(site))
        self.assertGreater(len(fields), 40)
        self.assertEqual(faults(found, fields, json.loads(REGISTER.read_text(encoding='utf-8'))['fields']), [])

    def test_the_check_itself(self):
        reg = {'a': {'missing': 1, 'why': 'said by the steps in other words'}}
        self.assertEqual(faults({'a': ['x']}, {'a': 2}, reg), [])
        self.assertEqual(len(faults({'a': ['x', 'y']}, {'a': 2}, reg)), 1)
        self.assertEqual(len(faults({'b': ['x']}, {'b': 1}, {})), 1)
        self.assertEqual(len(faults({}, {'a': 2}, reg)), 1)
        grows = {'a': {'share': 0.5, 'why': 'every post of the day adds one'}}
        self.assertEqual(faults({'a': ['x'] * 500}, {'a': 1000}, grows), [])
        self.assertEqual(faults({}, {'a': 1000}, grows), [])
        self.assertEqual(len(faults({'a': ['x'] * 501}, {'a': 1000}, grows)), 1)
        self.assertEqual(flat('On 17 December 2026 it began.'), flat('On 2026-12-17 it began'))


if __name__ == '__main__':
    if '--list' in sys.argv:
        for k, v in sorted(missing(Path(os.environ['PQ_SITE']))[0].items()):
            print(len(v), k, ', '.join(v[:8]))
    else:
        unittest.main()
