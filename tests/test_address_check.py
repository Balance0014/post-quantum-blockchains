#!/usr/bin/env python3
"""The address check (/quantum-address-check/, 0.7.31), without network:

- every address of tests/address_cases.json gives the expected result on the answers recorded from the real endpoints;
- its rules hold when sources fail, disagree, lag, lie or hang (tests/address_rules.js), and refused input reaches no source;
- the page exists in both languages, shows its answer and its form before any script runs, and carries no analytics;
- only this page's policy lets the browser talk to other hosts, and exactly to those the script asks;
- the box has no name and the form no address, so what is typed cannot end up in a link or in our address bar;
- the script writes to no storage and sends nothing to our own site;
- what a reader shares names the finding and never holds an address;
- the home, Bitcoin, Ethereum, questions and threat pages link it, and no other chain page does.

  python3 -B tests/test_address_check.py
"""
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402

SLUG = 'quantum-address-check'
JS = (ROOT / 'scripts/site/address.js').read_text(encoding='utf-8')
DOC = json.loads((ROOT / f'data/pages/{SLUG}.json').read_text(encoding='utf-8'))
CASES = json.loads((ROOT / 'tests/address_cases.json').read_text(encoding='utf-8'))['cases']


def node(*args):
    r = subprocess.run(['node', *args], capture_output=True, text=True, cwd=ROOT)
    return r.returncode, r.stdout + r.stderr


class Rules(unittest.TestCase):
    def test_every_case_on_its_recorded_answers(self):
        code, out = node('scripts/address_live.js', '--replay')
        self.assertEqual(code, 0, out)

    def test_failures_never_become_an_answer(self):
        code, out = node('tests/address_rules.js')
        self.assertEqual(code, 0, out)

    def test_the_cases_cover_every_kind(self):
        kinds = {c['expect']['k'] for c in CASES}
        self.assertLessEqual({'p2pk', 'spent', 'script', 'nokey', 'tap', 'hidden', 'unused', 'twin', 'key', 'sent', 'net', 'netcode', 'contract', 'deleg',
                              'err:secret', 'err:xpub', 'err:typo', 'err:testnet', 'err:name', 'err:other'}, kinds)
        ids = [c['id'] for c in CASES]
        self.assertEqual(len(ids), len(set(ids)))
        for c in CASES:
            self.assertTrue(c['why'] and c['what'] and (c.get('src', '').startswith('https://') or c['expect']['k'].startswith('err:')), c['id'])

    def test_every_result_and_error_has_words(self):
        u = DOC['ui']
        for c in CASES:
            k = c['expect']['k']
            if k.startswith('err:'):
                self.assertIn(k[4:], u['e'])
            elif k == 'hidden':
                self.assertTrue({'btcno', 'ethno', 'ethno1'} <= set(u['k']))
            else:
                self.assertIn(k, u['k'])
        for why in ('ok', 'late', 'busy', 'slow', 'down', 'odd', 'old'):
            self.assertIn(why, u['src'])


class Privacy(unittest.TestCase):
    def test_the_policy_lists_exactly_the_hosts_the_script_asks(self):
        code, out = node('-e', "console.log(JSON.stringify(require('./scripts/site/address.js').HOSTS))")
        self.assertEqual(code, 0, out)
        self.assertEqual(sorted(json.loads(out)), sorted(B.TOOL_HOSTS['address']))

    def test_the_script_keeps_and_tells_nothing(self):
        code = re.sub(r'/\*.*?\*/', '', JS, flags=re.S)
        for word in ('localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'sendBeacon', 'pushState', 'replaceState', 'location.hash', 'console.', 'XMLHttpRequest', 'eval('):
            self.assertNotIn(word, code)
        self.assertEqual(re.findall(r'\bfetch\((?!a, o\))', re.sub(r'io\.fetch\(', '', code)), [], 'requests go through ask(): no cookie, cache or referrer')

    def test_the_page_names_every_receiver_before_the_button_is_pressed(self):
        for lang in ('en', 'zh'):
            who = DOC['ui']['who'][lang]
            for name in ('mempool.space', 'blockstream.info', 'PublicNode', 'Pocket Network'):
                self.assertIn(name, who)

    def test_words(self):
        """No conclusion of safety, no urgency, no price; in Chinese the one term is 抗量子."""
        t = json.dumps({'ui': DOC['ui'], 'sections': DOC['sections'], 'lede': DOC['lede'], 'desc': DOC['desc']}, ensure_ascii=False)
        self.assertNotRegex(t, r'(?i)\b(safe|safely|secure|urgent|immediately|hurry|price)\b')
        for w in ('安全', '后量子', '价格', '立即', '赶紧', '马上'):
            self.assertNotIn(w, t)


class Page(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.out = Path(cls.tmp.name) / 'post-quantum-blockchains'
        r = subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/build_site.py'), '--out', str(cls.out), '--analytics'], capture_output=True, text=True, cwd=ROOT)
        if r.returncode:
            raise AssertionError(r.stdout[-2000:] + r.stderr[-3000:])

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def page(self, rel):
        return (self.out / rel / 'index.html').read_text(encoding='utf-8')

    def test_before_any_script(self):
        for lang, pre in (('en', ''), ('zh', 'zh/')):
            h = self.page(pre + SLUG)
            body = h[h.index('<main'):h.index('</main>')]
            self.assertIn(DOC['title'][lang], body)
            self.assertIn('id="adr-in"', body)
            self.assertIn('<noscript>', body)
            for s in DOC['sections']:
                self.assertIn(f'id="{s["id"]}"', body)
            self.assertLess(body.index('data-desc'), body.index('id="adr"'))
            self.assertLess(body.index('id="adr"'), body.index('id="types"'))

    def test_only_this_page_reaches_other_hosts_and_it_has_no_analytics(self):
        csp = lambda h: re.search(r'connect-src ([^;]*);', h).group(1).split()
        for pre in ('', 'zh/'):
            h = self.page(pre + SLUG)
            self.assertEqual(csp(h), ["'self'", *B.TOOL_HOSTS['address']])
            self.assertNotIn('cloudflareinsights', h)
        for f in self.out.rglob('index.html'):
            h = f.read_text(encoding='utf-8')
            if SLUG not in str(f.relative_to(self.out)) and 'connect-src' in h:
                self.assertLessEqual(set(csp(h)), {"'self'", 'https://cloudflareinsights.com'}, f)
                self.assertNotIn('assets/address.js', h, f)

    def test_errors_are_counted_by_the_page_built_in(self):
        """0.7.41 (scripts/site/err.js): every page names itself, the 404 page never the address asked for; the marker page rewrites its
        address before the counting script. This page says that it keeps nothing, so the counter is not on it at all."""
        named = lambda h: json.loads(re.search(r'window\.pqP=(\[.*?\]);', h).group(1))
        for rel in ('', 'zh', 'chains/bitcoin', 'zh/chains/bitcoin'):
            self.assertEqual(named(self.page(rel)), [B.PUBLIC_BASE, f'/{rel}/' if rel else '/'])
        self.assertEqual(named((self.out / '404.html').read_text(encoding='utf-8')), [B.PUBLIC_BASE, '/404/'])
        m = self.page('_/err')
        self.assertLess(m.index('history.replaceState'), m.index('data-cf-beacon'))
        for rel, says in ((SLUG, 'This page keeps nothing: no analytics'), ('zh/' + SLUG, '本页不留任何记录：不做访问统计')):
            h = self.page(rel)
            self.assertIn(says, h)
            for x in ('pqP', '_/err', 'pq-err', 'data-cf-beacon', 'cloudflareinsights'):
                self.assertNotIn(x, h, rel)

    def test_the_box_cannot_leak(self):
        for pre in ('', 'zh/'):
            h = self.page(pre + SLUG)
            form = re.search(r'<form class="adr".*?</form>', h, re.S).group(0)
            self.assertNotRegex(form, r'<input[^>]*\sname=')
            self.assertNotIn('action=', form)
            for a in ('method="dialog"', 'autocomplete="off"', 'spellcheck="false"', 'autocapitalize="none"'):
                self.assertIn(a, form)

    def test_linked_where_holders_look(self):
        for pre in ('', 'zh/'):
            link = f'href="{B.PUBLIC_BASE}{pre}{SLUG}/"'
            for rel in ('', 'chains/bitcoin', 'chains/ethereum', 'questions', 'quantum-threat'):
                h = self.page(pre + rel)
                self.assertIn(link, h[h.index('<main'):h.index('</main>')], rel)
            h = self.page(pre + 'chains/solana')
            self.assertNotIn(link, h[h.index('<main'):h.index('</main>')])


if __name__ == '__main__':
    unittest.main()
