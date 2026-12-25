"""No regular expression with a lookbehind ((?<=x) or (?<!x)) in the scripts a browser runs (12-16).

Safari before 16.4 cannot parse one, and a script that does not parse does not run at all: search, filters, sharing and menus
were dead there. Checked: scripts/site/app.js, address.js, cards.js, say.js, search.js, err.js, fail.js, sw.js, sw-off.js, the inline scripts of
page.html and of the built 404 page. It also runs the replacements (the block between @pure-start and @pure-end in app.js) on
samples against the lookbehind forms they replaced, in Node.

  python3 -B tests/test_old_browsers.py
"""
import json
import re
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / 'scripts' / 'site'
BROWSER_JS = ['app.js', 'address.js', 'cards.js', 'say.js', 'search.js', 'err.js', 'fail.js', 'sw.js', 'sw-off.js']

LOOKBEHIND = re.compile(r'\(\?<[=!]')  # Safari before 16.4 cannot parse one


def inline_scripts(html):
    return [m.group(1) for m in re.finditer(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>', html, re.S)]


def js_sources():
    out = {}
    for n in BROWSER_JS:
        out[n] = (SITE / n).read_text(encoding='utf-8')
    for i, s in enumerate(inline_scripts((SITE / 'page.html').read_text(encoding='utf-8'))):
        out[f'page.html script {i + 1}'] = s
    nf = ROOT / '_site' / '404.html'
    if nf.exists():
        for i, s in enumerate(inline_scripts(nf.read_text(encoding='utf-8'))):
            out[f'_site/404.html script {i + 1}'] = s
    return out


class OldBrowsers(unittest.TestCase):
    def test_no_lookbehind_in_the_scripts_a_browser_runs(self):
        bad = []
        for name, src in js_sources().items():
            for m in LOOKBEHIND.finditer(src):
                bad.append(f'{name}:{src[:m.start()].count(chr(10)) + 1}: {src[m.start():m.start() + 40]!r}')
        self.assertEqual(bad, [], 'a script with a lookbehind does not run at all in Safari before 16.4 (search, filters, sharing, menus dead); write it without:\n' + '\n'.join(bad))

    def test_lookbehind_free_replacements_give_the_same_results(self):
        node = shutil.which('node')
        if not node:
            self.skipTest('node is not installed')
        app = (SITE / 'app.js').read_text(encoding='utf-8')
        m = re.search(r'/\* @pure-start.*?\*/\n(.*?)/\* @pure-end \*/', app, re.S)
        self.assertTrue(m, 'the @pure-start / @pure-end block is gone from app.js')
        js = m.group(1) + r'''
const out = {};
const fmt = (d) => "<" + d + ">";
// 1. dates: never one that is part of an address or path
const OLD_ISO = new RegExp("(?<![\\w/.-])(\\d{4})-(\\d{2})-(\\d{2})(?![\\w/]|-\\w)", "g");
out.iso = ["Checked 2026-12-16.", "2026-12-16", "see example.org/2025-05-15-upgrade now", "a 2025-05-15-x b", "from 2025-05-15, 2025-06-01 and 2025-07-02;", "x2026-12-16", "v-2026-12-16", "(2026-12-16)", "a/2026-12-16", "2026-12-16/x", "2026-12-16 2026-12-17"]
  .map((s) => [s.replace(OLD_ISO, (d) => fmt(d)), isoDates(s, fmt)]);
// 2. hyphenated names
const OLD_HY = new RegExp("(?<![\\w\\-./])[A-Za-z0-9]+(?:[-\\u2013][A-Za-z0-9]+)+(?![\\w\\-/]|\\.\\w)", "g");
out.hy = ["ML-DSA-65 and Falcon-512", "x ML-DSA-65.", "a.b-c d-e/f g-h", "(2026-12-15)", "OP-RETURN, SLH-DSA-SHA2-128s;", "foo/bar-baz", "BIP-360 – x", "e-mail", "A–B c", "-ML-DSA", "1-2-3-4", "xx-yy.zz"]
  .map((s) => [s.replace(OLD_HY, (w) => "[" + w + "]"), hyphenated(s, (w) => "[" + w + "]")]);
// 3. cut after a mark
out.sa = ["你好，世界，再见", "你好，", "，你好", "无逗号", "a，，b", ""].map((s) => [s.split(/(?<=，)/).filter(Boolean), splitAfter(s, "，")]);
// 4. the verdict
out.vd = ["今天 12 条；其中 3 条。", "x；", "A is 5. 6 more. Then 7", "no split here", "a；b；c", "v 1.2. 3 x"].map((s) => [s.split(/(?<=；)|(?<=\.) (?=\d)/).filter(Boolean), splitVerdict(s)]);
// 5. glossary terms: a term starting with a letter or digit is not one inside a longer word or name
const terms = ["BIP", "ML-DSA", "Falcon", "公钥", "ECDSA"];
const mk = (lb) => new RegExp(terms.map((t) => { const e = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); return /^[\x00-\x7f]/.test(t) ? (lb ? "(?<![A-Za-z0-9-])" : "") + e + "(?:-[0-9]+)?(?![A-Za-z0-9])" : e; }).sort((a, b) => b.length - a.length).join("|"), lb ? "" : "g");
const o = mk(true), n = mk(false);
out.gl = ["BIP-360 and ML-DSA-65", "xBIP BIP", "e-BIP ECDSA", "ML-DSA", "ML-DSA-65 ML-DSA", "用公钥签名", "the Falcon-512", "ECDSAx ECDSA", "a-ECDSA b", "公钥 BIP", "1BIP 2 BIP-1"]
  .map((s) => { const a = o.exec(s), b = glFind(n, s); return [a && [a.index, a[0]], b && [b.index, b[0]]]; });
console.log(JSON.stringify(out));
'''
        r = subprocess.run([node, '-e', js], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        res = json.loads(r.stdout)
        for k, pairs in res.items():
            for old, new in pairs:
                self.assertEqual(old, new, f'{k}: the new form gives {new}, the lookbehind form gave {old}')
        self.assertTrue(all(len(v) > 3 for v in res.values()))


if __name__ == '__main__':
    unittest.main(verbosity=2)
