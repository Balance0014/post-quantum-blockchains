#!/usr/bin/env python3
"""The address check (/quantum-address-check/, 0.7.31), without network:

- every address of tests/address_cases.json gives the expected result on the answers recorded from the real endpoints;
- its rules hold when sources fail, disagree, lag, lie or hang (tests/address_rules.js), and refused input reaches no source;
- the page exists in both languages, shows its answer and its form before any script runs, and carries no analytics;
- only this page's policy lets the browser talk to other hosts, and exactly to those the script asks;
- the box has no name and the form no address, so what is typed cannot end up in a link or in our address bar;
- the script writes to no storage and sends nothing to our own site;
- what a reader shares names the finding and never holds an address;
- the home, questions and threat pages and the page of every chain it answers for link it, and no other chain page does (0.7.41);
- each chain in it has its address form, its rule's source and our own data's verdict on the page, and a chain's stage is the one its page has.

  python3 -B tests/test_address_check.py
"""
import html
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
NAMES = {c['id']: (c['name'], c.get('zh_name') or c['name']) for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']}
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
                              'self', 'hash', 'scr', 'prog', 'burn', 'pq', 'members', 'handed', 'rekey', 'unsure', 'unread', 'stored', 'rule', 'ruleyes',
                              'err:secret', 'err:xpub', 'err:typo', 'err:space', 'err:testnet', 'err:name', 'err:other', 'err:pick'}, kinds)
        ids = [c['id'] for c in CASES]
        self.assertEqual(len(ids), len(set(ids)))
        for c in CASES:
            self.assertTrue(c['why'] and c['what'] and (c.get('src', '').startswith('https://') or c['expect']['k'].startswith('err:')), c['id'])

    def test_every_result_and_error_has_words(self):
        u = DOC['ui']
        for c in CASES:
            k = c['expect']['k']
            if k.startswith('err:') and k != 'err:pick':
                self.assertIn(k[4:], u['e'])
        self.assertTrue({'two', 'may'} <= set(u['pick']))  # the words of a result: tests/address_rules.js
        for why in ('ok', 'late', 'busy', 'slow', 'down', 'odd', 'old', 'alone', 'local'):
            self.assertIn(why, u['src'])


class Coverage(unittest.TestCase):
    """0.7.56: how the table says each chain is checked (looked up, read from the address, the rule only) is what the script does with each chain's own sample addresses."""

    def test_groups(self):
        eg = json.loads((ROOT / 'tests/address_examples.json').read_text(encoding='utf-8'))['examples']
        does = {x['chain']: 'look' if x['lookup'] else 'rule' if x['expect']['k'] in ('rule', 'ruleyes') else 'read' for x in eg}
        self.assertEqual({k: x['how'] for k, x in DOC['chains'].items()}, does)
        head = next(s for s in DOC['sections'] if s['id'] == 'types')['h']
        for lang in ('en', 'zh'):
            self.assertIn('{chains}', head[lang], 'the number of chains is counted at the build, never typed')
        self.assertEqual({r['c'] for r in DOC['rows']}, set(DOC['chains']), 'every chain the page checks has its row')
        for r in DOC['rows']:
            self.assertIn(r['when'], DOC['ui']['cov']['when'])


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

    def test_the_page_names_every_receiver_beside_the_box(self):
        """The line under the box links the section that names them; a host the script asks and the section leaves out fails here."""
        # 0.7.52: each host with its chain and its name, and one sentence of the list must hold both. "PublicNode" anywhere used to do for all
        # of its hosts, so the six networks asked about an address that has sent nothing on Ethereum were named nowhere
        who = {'mempool.space': ('Bitcoin', '比特币', 'mempool.space'), 'blockstream.info': ('Bitcoin', '比特币', 'blockstream.info'), 'sochain.com': ('Bitcoin', '比特币', 'SoChain'),
               'ethereum-rpc.publicnode.com': ('Ethereum', '以太坊', 'PublicNode'), 'eth.api.pocket.network': ('Ethereum', '以太坊', 'Pocket Network'),
               'bsc-rpc.publicnode.com': ('BNB Chain', 'BNB Chain', 'PublicNode'), 'base-rpc.publicnode.com': ('Base', 'Base', 'PublicNode'),
               'arbitrum-one-rpc.publicnode.com': ('Arbitrum One', 'Arbitrum One', 'PublicNode'), 'polygon-bor-rpc.publicnode.com': ('Polygon', 'Polygon', 'PublicNode'),
               'optimism-rpc.publicnode.com': ('OP Mainnet', 'OP Mainnet', 'PublicNode'), 'avalanche-c-chain-rpc.publicnode.com': ('Avalanche', 'Avalanche', 'PublicNode'),
               'litecoinspace.org': ('Litecoin', '莱特币', 'Litecoin Space'), 'xrplcluster.com': ('XRP', 'XRP', 'XRPL Cluster'), 'api.trongrid.io': ('TRON', '波场', 'TronGrid'),
               'tron-rpc.publicnode.com': ('TRON', '波场', 'PublicNode'), 'toncenter.com': ('TON', 'TON', 'Toncenter'), 'api.mainnet.aptoslabs.com': ('Aptos', 'Aptos', 'Aptos Labs'),
               'aptos-rest.publicnode.com': ('Aptos', 'Aptos', 'PublicNode'), 'api.tzkt.io': ('Tezos', 'Tezos', 'TzKT'), 'chainz.cryptoid.info': ('Dash', '达世币', 'Chainz'),
               'dash-rpc.publicnode.com': ('Dash', '达世币', 'PublicNode'), 'cosmos-rest.publicnode.com': ('Cosmos Hub', 'Cosmos Hub', 'PublicNode'),
               'mainnet-idx.4160.nodely.dev': ('Algorand', 'Algorand', 'Nodely'), 'near.api.pocket.network': ('NEAR', 'NEAR', 'Pocket Network')}
        sec = next(s for s in DOC['sections'] if s['id'] == 'privacy')
        for lang in ('en', 'zh'):
            rows, t = [(NAMES[DOC['chains'][r['c']]['id']][lang == 'zh'], r['to'][lang]) for r in DOC['asks']], json.dumps([b['p'][lang] for b in sec['body'] if 'p' in b], ensure_ascii=False)
            for h in B.TOOL_HOSTS['address']:
                host = h.split('//')[1]
                self.assertIn(host, who, f'{host} is asked by the script: name it on the page, then here')
                coin, name = who[host][lang == 'zh'], who[host][2]
                self.assertTrue(any((coin in c or coin in x) and name in x for c, x in rows), f'{host} is asked and no row names {name} for {coin} ({lang})')
            # the promise of 0.7.31, word for word (0.7.41: visits and errors are not counted on this page either)
            self.assertIn({'en': 'This page keeps nothing: no analytics, no cookies, no address in links or shared images.', 'zh': '本页不留任何记录：不做访问统计，不用 Cookie，链接和分享图里也没有地址。'}[lang], t)
            self.assertIn('href="#privacy"', re.search(r'id="adr-who">.*', (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8')).group(0))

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
            self.assertIn(f"<h1>{DOC['title'][lang]}</h1>", html.unescape(body))
            self.assertIn('id="adr-in"', body)
            self.assertIn('<noscript>', body)
            for s in DOC['sections']:
                self.assertIn(f'id="{s["id"]}"', body)
            self.assertLess(body.index('data-desc'), body.index('id="adr"'))
            self.assertTrue(all('loading="lazy"' in x for x in re.findall(r'<img class="cic"[^>]*>', body)), 'the marks of 25 chains are 65 KB: they load as the reader gets to them')
            self.assertGreaterEqual(body.count('class="cic"'), 20, 'a chain named in a list has its mark')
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
            for rel in ('', 'questions', 'quantum-threat', *(f"chains/{c['id']}" for c in DOC['chains'].values())):
                h = self.page(pre + rel)
                self.assertIn(link, h[h.index('<main'):h.index('</main>')], rel)
            for rel in ('chains/monero', 'chains/bnb-chain'):
                h = self.page(pre + rel)
                self.assertNotIn(link, h[h.index('<main'):h.index('</main>')], rel)
            home = self.page(pre)
            self.assertLess(home.index('id="check"'), home.index('class="check-a"'), 'the way in stands under the coin search')
            self.assertLess(home.index('class="check-a"'), home.index('</form>', home.index('id="check"')))

    def test_each_chain_answers_from_our_own_data(self):
        """The second and third answers: the stage of a chain is the one its own page has."""
        chains = {c['id']: c for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']}
        for lang, pre in (('en', ''), ('zh', 'zh/')):
            h = self.page(pre + SLUG)
            i = h.index('"adr":{"') + len('"adr":')
            adr = json.JSONDecoder().raw_decode(h[i:])[0]
            self.assertEqual(set(adr), set(DOC['chains']) | set(DOC['own']))
            for k, a in adr.items():
                self.assertEqual(a['s'], chains[a['id']]['stage'], k)
                self.assertTrue(a['n'] and a['r'].startswith('https://'), k)
                self.assertFalse({'w', 'v', 'd'} & set(a), f'{k}: the page says what the chain shows of the key and its stage, no verdict and no advice')


if __name__ == '__main__':
    unittest.main()
