"""A page that breaks for a reader is counted by page and kind, and by nothing else (0.7.41, P311). Offline, no site is built.

scripts/site/err.js runs in Node on a small stand-in for the browser: every kind of error, what is left out (Do Not Track, Global
Privacy Control, extensions, storage switched off), once a day, and never a word of the error, the ?query or the #hash.
The marker page's own script, and what scripts/visitor_errors.py makes of Cloudflare's answer. The same in real browsers:
tests/e2e/negative.spec.js and address-check.spec.js. The built pages: tests/test_address_check.py.

  python3 -B tests/test_visitor_errors.py
"""
import json
import re
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import visitor_errors as V  # noqa: E402

ADDR = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq'
BASE, PAGE = '/post-quantum-blockchains/', '/zh/chains/bitcoin/'
# steps: [what, value]…; out: the marker addresses asked for, each frame's referrer policy, and everything kept in storage
HARNESS = r"""
const vm = require('vm'), { code, steps, env } = JSON.parse(require('fs').readFileSync(0, 'utf8'));
const L = {}, frames = [], store = { ...env.store }; let day = '2026-12-26T10:00:00.000Z', timers = [];
const doc = { readyState: env.loading ? 'loading' : 'complete', doNotTrack: undefined,
  createElement: () => ({ setAttribute() {} }), body: { appendChild: (f) => frames.push([f.src, f.referrerPolicy, f.hidden]), removeChild() {} } };
const w = { addEventListener: (t, f) => (L[t] = L[t] || []).push(f), document: doc, navigator: { onLine: true, ...env.nav }, ...env.win,
  location: { origin: 'https://balance0014.github.io', href: env.href, search: '?q=ADDR', hash: '#ADDR', pathname: '/typed/ADDR' },
  localStorage: { getItem: (k) => { if (env.nostore) throw new Error('blocked'); return k in store ? store[k] : null; }, setItem: (k, v) => { if (env.nostore) throw new Error('blocked'); store[k] = v; } },
  setTimeout: (f, ms) => { if (ms < 1000) timers.push(f); }, Date: class { toISOString() { return day; } } };
w.window = w; vm.createContext(w); vm.runInContext(code, w);
const flush = () => { while (timers.length) timers.shift()(); };
for (const [what, v] of steps) {
  if (what === 'day') day = v; else if (what === 'load') { doc.readyState = 'complete'; (L.load || []).forEach((f) => f({})); }
  else if (what === 'fail') w.pqN(v); else { L[what].forEach((f) => f(v)); }
  flush();
}
console.log(JSON.stringify({ frames, store }));
"""
FILE = 'https://balance0014.github.io/post-quantum-blockchains/assets/app.js?v=1'


def run(steps, **env):
    code = f'window.pqP={json.dumps([BASE, PAGE])};' + B.ERR_JS
    p = subprocess.run(['node', '-e', HARNESS], input=json.dumps({'code': code, 'steps': steps, 'env': env}), capture_output=True, text=True)
    if p.returncode:
        raise AssertionError(p.stderr[-1500:])
    return json.loads(p.stdout)


def error(name='TypeError', **kw):
    return ['error', {'filename': FILE, 'message': f'Uncaught {name}: {ADDR} is not a function', 'error': {'name': name, 'stack': ADDR}, **kw}]


def rejection(reason, **kw):
    return ['unhandledrejection', {'reason': reason, **kw}]


def kinds(out):
    return [re.fullmatch(re.escape(BASE) + r'_/err/#([a-z-]+)' + re.escape(PAGE), f[0]).group(1) for f in out['frames']]


class Counted(unittest.TestCase):
    def test_each_kind_with_the_page_built_in_and_nothing_else(self):
        for step, kind in ((error(), 'type'), (error('ReferenceError'), 'reference'), (error('SyntaxError'), 'syntax'), (error('RangeError'), 'range'),
                           (error('NotAllowedError'), 'other'), (error(ADDR), 'other'), (error(error=None), 'type'), (error(error=None, message=ADDR), 'other'),
                           (rejection({'name': 'TypeError', 'message': ADDR}), 'type'), (rejection(ADDR), 'other'), (rejection(None), 'other'),
                           (['fail', 'no-js'], 'no-js')):
            out = run([step])
            self.assertEqual(kinds(out), [kind], step)
            self.assertEqual(out['frames'][0][1:], ['origin', True], 'the marker page is hidden and learns no address of the page')
            self.assertEqual(out['store'], {'pq-err': f'2026-12-26 {kind}{PAGE}'})
            self.assertNotIn(ADDR, json.dumps(out))

    def test_once_a_day_for_a_kind_on_a_page(self):
        out = run([error(), error(), error('RangeError'), rejection({'name': 'TypeError'}), ['day', '2026-12-27T00:00:01.000Z'], error(), error()])
        self.assertEqual(kinds(out), ['type', 'range', 'type'])
        self.assertEqual(out['store'], {'pq-err': f'2026-12-27 type{PAGE}'}, "yesterday's list is gone")
        self.assertEqual(run([error()], store={'pq-err': f'2026-12-26 type{PAGE}'})['frames'], [], 'also after the page was opened again')
        self.assertEqual(kinds(run([error()], store={'pq-err': f'2026-12-26 type{PAGE}more/ no-type{PAGE}'})), ['type'], 'another page or kind is another count')
        self.assertEqual(kinds(run([error()], store={'pq-err': '[broken'})), ['type'])

    def test_it_waits_for_the_page(self):
        self.assertEqual(run([error()], loading=True)['frames'], [])
        self.assertEqual(kinds(run([error(), ['load', 0]], loading=True)), ['type'])

    def test_not_counted(self):
        for env in ({'nav': {'doNotTrack': '1'}}, {'nav': {'doNotTrack': 'yes'}}, {'nav': {'msDoNotTrack': '1'}}, {'win': {'doNotTrack': '1'}},
                    {'nav': {'globalPrivacyControl': True}}, {'nav': {'doNotTrack': '0', 'globalPrivacyControl': True}}, {'nostore': True}, {'nav': {'onLine': False}}):
            out = run([error(), rejection({'name': 'TypeError'}), ['fail', 'no-css']], **env)
            self.assertEqual((out['frames'], out['store']), ([], {}), env)
        for env in ({'nav': {'doNotTrack': '0'}}, {'nav': {'doNotTrack': 'unspecified'}}, {'nav': {'doNotTrack': None, 'globalPrivacyControl': False}}):
            self.assertEqual(kinds(run([error()], **env)), ['type'], env)
        for step in (error(filename='chrome-extension://abc/x.js'), error(filename='https://static.cloudflareinsights.com/beacon.min.js'), error(filename='', message='Script error.', error=None),
                     error(filename='https://balance0014.github.io.example/x.js'), error(message='ResizeObserver loop limit exceeded', error=None), error(defaultPrevented=True),
                     rejection({'name': 'TypeError', 'stack': 'at moz-extension://abc/x.js:1'}), rejection({'name': 'AbortError'}, defaultPrevented=True)):
            self.assertEqual(run([step])['frames'], [], step)


class Marker(unittest.TestCase):
    def test_the_path_it_takes_is_kind_and_page_only(self):
        js = re.fullmatch(r'<script>(.*)</script>', B.ERR_MARKER).group(1)
        code = ('const vm=require("vm");for(const h of JSON.parse(process.argv[1])){const w={document:{referrer:"https://balance0014.github.io/x/?q=1"},location:{hash:h,pathname:"/b/_/err/",origin:"https://balance0014.github.io"},history:{replaceState:(a,b,u)=>{w.u=u}}};'
                'vm.runInNewContext(process.argv[2],w);console.log(w.u+" "+w.document.referrer)}')
        hashes = ['#type/zh/chains/bitcoin/', '#no-css/404/', '#other/v/0.7.41/', '', '#type', '#type/a?b=1', '#type/<b>', '#Type/a/']
        p = subprocess.run(['node', '-e', code, json.dumps(hashes), js], capture_output=True, text=True)
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertEqual(p.stdout.split('\n')[:-1], [f'/b/_/err/{x} https://balance0014.github.io/' for x in ('type/zh/chains/bitcoin/', 'no-css/404/', 'other/v/0.7.41/', '', '', '', '', '')])


class MorningReading(unittest.TestCase):
    def test_pages_and_kinds_of_one_day(self):
        g = lambda path, n, b='Chrome': {'dimensions': {'requestPath': '/post-quantum-blockchains/_/err/' + path, 'userAgentBrowser': b}, 'count': n}
        real, own = V.rows([g('type/chains/bitcoin/', 2), g('type/chains/bitcoin/', 1, 'MobileSafari'), g('no-js/zh/', 1), g('type/', 1), g('', 9), g('madeup/chains/bitcoin/', 5),
                            g('type/chains/bitcoin/', 40, 'ChromeHeadless')], lambda b: 'headless' in b.lower())
        self.assertEqual(dict(real), {('/chains/bitcoin/', 'type'): 3, ('/zh/', 'no-js'): 1, ('/', 'type'): 1})
        self.assertEqual(dict(own), {('/chains/bitcoin/', 'type'): 40})
        text = V.report('2026-12-26', real, own).split('\n')
        self.assertIn('页面出错 5 次，在 3 页', text[0])
        self.assertIn('3 次  /chains/bitcoin/', text[1])
        self.assertEqual(text[-1], '  另有自动测试 40 次，不算')
        self.assertIn('页面出错 0 次', V.report('2026-12-26', {}, {}))

    def test_every_kind_has_a_name(self):
        js = (ROOT / 'scripts/site/err.js').read_text(encoding='utf-8')
        listed = re.search(r'Kinds: (.*?)\.\n', js, re.S).group(1)
        self.assertEqual(sorted(V.KINDS), sorted(re.findall(r'\b(type|reference|syntax|range|other|no-js|no-css|no-run)\b', listed)))


class Sweep(unittest.TestCase):
    """0.7.52: a program that walks the site without our files is counted apart; a file that is really gone is not taken for one."""
    row = staticmethod(lambda page, kind='no-js', hour='01', where='CN', browser='Unknown', n=1: {'count': n, 'dimensions': {
        'requestPath': f'/post-quantum-blockchains/_/err/{kind}/{page}/', 'datetimeHour': f'2026-12-28T{hour}:00:00Z', 'countryName': where, 'userAgentBrowser': browser}})

    def test_page_after_page_in_one_hour_is_a_sweep(self):
        got = [self.row(f'chains/c{i}', k) for i in range(V.SWEEP) for k in ('no-js', 'no-css')]
        self.assertEqual(len(V.sweeps(got + [self.row('chains/x', hour='23')])), 2 * V.SWEEP)
        self.assertIn('推断', V.report('2026-12-28', {}, {}, swept=20))

    def test_a_real_fault_stays_in_the_count(self):
        many = [f'chains/c{i}' for i in range(V.SWEEP)]
        for got in ([self.row(p) for p in many[1:]], [self.row(p, 'type') for p in many], [self.row(p, hour=f'{i:02d}') for i, p in enumerate(many)],
                    [self.row(p, where=f'C{i}') for i, p in enumerate(many)], [self.row(p, n=2 if i == 0 else 1) for i, p in enumerate(many)]):
            self.assertEqual(V.sweeps(got), [])

if __name__ == '__main__':
    unittest.main()
