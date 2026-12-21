"""A source link is never named by its bare site name (12-10: 39 chain pages listed sources called only "github.com").

The page names a source without its own label with srcShort() (link text) and srcAuto() (tooltip) in scripts/site/app.js.
This test runs both, as the
page has it, in Node over every source address in data/chains.json, in English and Chinese, and fails if a name is only
a domain or a raw address ("delvingbitcoin.org/t/…", 12-10). It also fails if a link helper falls back to host() for its
words again, or build_site.py names a source by its address. The built pages are checked too: scripts/validate.py --site.
(python3 -B tests/test_source_names.py)"""
import json
import re
import shutil
import subprocess
import unittest
from urllib.parse import urlsplit
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP = (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8')


def urls():
    out = set()

    def walk(o, key=''):
        if isinstance(o, dict):
            for k, v in o.items():
                walk(v, k)
        elif isinstance(o, list):
            for v in o:
                walk(v, key)
        elif isinstance(o, str) and o.startswith('https://') and key in ('', 'url', 'source_url', 'sources'):
            out.add(o)
    for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']:
        for k in ('sources', 'extra_sources', 'milestones', 'checks', 'migration', 'audit', 'exposure', 'supply',
                  'pq_mainnet_since', 'closed_unmerged', 'nothing_public', 'basis_cite', 'unverified'):
            walk(c.get(k), k)
    return sorted(out)


# a raw address as words: a site name, optionally followed by a path ("docs.stable.xyz/en/reference/tokenomics")
RAW = re.compile(r'(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(/\S*)?')


def function(name, arg='(u)'):
    m = re.search(r'^const ' + name + r' = ' + re.escape(arg) + r' => \{\n.*?^\};\n', APP, re.S | re.M) or \
        re.search(r'^const ' + name + r' = ' + re.escape(arg) + r' => .*?;\n', APP, re.M)
    assert m, f'{name} not found in app.js'
    return m.group(0)


class SourceNames(unittest.TestCase):
    def test_no_link_falls_back_to_the_bare_site(self):
        self.assertNotRegex(APP, r'label \|\| host\(', 'a link helper names a source by host(); use srcShort()')
        # link words never come straight from host(): every <a …>…</a> template takes its words from srcShort() or its own label
        self.assertEqual(re.findall(r'<a [^`]*?>\$\{esc\(host\(', APP), [], 'a link shows host() as its words; use srcShort()')
        self.assertNotIn('srcName', APP)

    def test_build_site_never_names_a_source_by_its_address(self):
        import sys
        sys.path.insert(0, str(ROOT / 'scripts'))
        import build_site
        bad = []
        for u in urls():
            lab = build_site.link_label(u)
            for t in ([lab.get('en'), lab.get('zh')] if isinstance(lab, dict) else [lab]):
                if t and RAW.fullmatch(t.strip()) and t.strip() != urlsplit(u).path.rstrip('/').split('/')[-1]:
                    bad.append(f'{u} -> {t!r}')
        self.assertEqual(bad, [], '\n'.join(bad[:20]))

    @unittest.skipUnless(shutil.which('node'), 'node not installed')
    def test_every_source_has_a_name_beyond_its_domain(self):
        # 0.7.26: a page's real title comes from data/source-titles.json (D.srcT, checked by titleOk); without one, the address's parts
        js = ('let lang = "en";\nconst D = { srcT: JSON.parse(require("fs").readFileSync(' + json.dumps(str(ROOT / 'data' / 'source-titles.json')) + ', "utf8")).titles };\n' +
              function('host') + function('txAt', '(seg)') + function('titleOk', '(t)') + function('srcAuto') + function('srcShort', '(u, brief)') +
              'const us = JSON.parse(require("fs").readFileSync(0, "utf8")); const out = {};\n'
              'for (const l of ["en", "zh"]) { lang = l; out[l] = us.flatMap((u) => [[u, srcAuto(u)], [u, srcShort(u)]]); }\n'
              'process.stdout.write(JSON.stringify(out));')
        all_urls = urls()
        self.assertGreater(len(all_urls), 500)
        got = json.loads(subprocess.run(['node', '-e', js], input=json.dumps(all_urls), capture_output=True, text=True, check=True).stdout)
        site = lambda u: re.sub(r'^www\.', '', urlsplit(u).hostname or '')
        bad = [f'{lang}: {u} -> {n!r}' for lang, rows in got.items() for u, n in rows if n.strip() in (site(u), urlsplit(u).hostname)]
        # a link's words are never the raw address either (a file named by its own name is fine)
        bad += [f'{lang}: {u} -> {n!r}' for lang, rows in got.items() for u, n in rows[1::2]
                if RAW.fullmatch(n.strip()) and n.strip() != urlsplit(u).path.rstrip('/').split('/')[-1]]
        self.assertEqual(bad, [], '\n'.join(bad[:20]))


if __name__ == '__main__':
    unittest.main(verbosity=2)
