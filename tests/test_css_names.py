"""One class name, one meaning, across every page's styles.

12-09: the chains table switched a state class "nf" (no filters) onto its count line, and "nf" was also the 404 page's own
block, styled bare as `.nf{padding-block:48px 64px}`. Every visitor to the home page saw a 112 px empty band above the
table. Both names were fine on their own page; nothing checked one against the other.

1. A class a script switches on (classList.toggle/add/replace, or a `cond ? " x" : ""` inside a class attribute) is a
   state of the element it lands on. Its rules must name that owner (`.list-h.no-filters`) or sit under an ancestor
   (`.legend .off i`), never stand alone as the start of a rule (`.nf{…}`, `.nf h1`), because a bare rule is some other
   component's style and comes along with the class. States set on <html> or <body> are page-wide and exempt.
2. A new component class (one whose rules start with it alone) may not be two characters or fewer. Short names are where
   pages collide; the ones already in use are frozen below, and the list may only shrink. A new one takes a prefixed
   name (`nf-q`, `of-hero`) or lives under its page's own class.

  python3 -B tests/test_css_names.py
  CSS_NAMES_ROOT=<a checkout> python3 -B tests/test_css_names.py   # the same check on another copy of the code
"""
import os
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(os.environ.get('CSS_NAMES_ROOT') or Path(__file__).resolve().parent.parent)
SITE = ROOT / 'scripts' / 'site'

# Modifiers with one meaning wherever they are used, so a bare rule is their meaning, not another page's:
SHARED = {
    'mf': 'a card or figure that folds on phones; the same behaviour on every page',
    'mf-h': 'the always-visible head of an "mf" block',
    'mono': 'monospace type',
    'sr': 'out of sight and still read aloud',
}

# Component classes of two characters or fewer in use on 12-10. Do not add to this list: give a new class a longer,
# prefixed name. Remove a name here when its class goes.
SHORT = set('am ci ct cu cw dd dg ev fl gh go kv mc mf mg mx nf ng nk q5 qd qh ql qn qr qt qx rc '
            's0 s1 s2 s3 s4 s5 sr sw tl vh wm xc xh xk xl xr yl yx'.split())

PSEUDO = re.compile(r':{1,2}[\w-]+(\((?:[^()]|\([^()]*\))*\))?')


def css_rules():
    """(selector, line) for every rule in style.css; at-rule wrappers are walked into."""
    src = (SITE / 'style.css').read_text(encoding='utf-8')
    src = re.sub(r'/\*.*?\*/', lambda m: re.sub(r'[^\n]', ' ', m.group(0)), src, flags=re.S)
    for m in re.finditer(r'([^{}]+)\{[^{}]*\}', src):
        line = src.count('\n', 0, m.start(1) + len(m.group(1)) - len(m.group(1).lstrip())) + 1
        for part in m.group(1).split(','):
            part = part.strip()
            if part and not part.startswith('@'):
                yield part, line


def bare_roots():
    """class -> selectors whose first compound is that class alone (pseudo-classes aside)."""
    out = {}
    for sel, line in css_rules():
        first = re.split(r'\s*[ >+~]\s*', sel, maxsplit=1)[0]
        bare = PSEUDO.sub('', first)
        if re.fullmatch(r'\.[\w-]+', bare):
            out.setdefault(bare[1:], []).append(f'style.css:{line} {sel}')
    return out


def scripts():
    files = sorted(SITE.glob('*.js')) + [ROOT / 'scripts' / 'build_site.py']
    return [(f.name, f.read_text(encoding='utf-8')) for f in files if f.exists()]


def class_attrs(s):
    """(offset, value) of every class="..." in a script; a ${...} inside the value may hold quotes of its own."""
    for m in re.finditer(r'class="', s):
        i, depth = m.end(), 0
        while i < len(s):
            if s.startswith('${', i):
                depth += 1; i += 2; continue
            if depth and s[i] == '{':
                depth += 1
            elif depth and s[i] == '}':
                depth -= 1
            elif not depth and s[i] in '"\n':
                break
            i += 1
        yield m.start(), s[m.end():i]


def state_classes():
    """class -> places a script switches it on an element other than <html>/<body>."""
    out = {}
    for name, s in scripts():
        for m in re.finditer(r'([\w$.\]\[)(]*?)\.classList\.(?:toggle|add|replace)\(\s*["\']([\w-]+)["\']', s):
            if re.search(r'document\.(documentElement|body)$|\bhtml$|\broot$', m.group(1)):
                continue
            out.setdefault(m.group(2), []).append(f'{name}:{s.count(chr(10), 0, m.start()) + 1} classList "{m.group(2)}"')
        for at, attr in class_attrs(s):
            for e in re.finditer(r'\$\{(?:[^{}]|\{[^{}]*\})*\}', attr):
                for w in re.findall(r'\?\s*["\']\s*([\w-]+)\s*["\']\s*:\s*["\']\s*["\']|:\s*["\']\s+([\w-]+)\s*["\']', e.group(0)):
                    c = w[0] or w[1]
                    out.setdefault(c, []).append(f'{name}:{s.count(chr(10), 0, at) + 1} class="{attr[:60]}"')
    return out


class ClassNames(unittest.TestCase):
    def test_a_state_class_is_never_another_components_bare_rule(self):
        roots, bad = bare_roots(), []
        for c, where in sorted(state_classes().items()):
            if c in roots and c not in SHARED:
                bad.append(f'"{c}" is switched on by {where[0]} but styled bare at {roots[c][0]}: '
                           f'name the owner (.owner.{c}) or rename one of them')
        self.assertEqual(bad, [], '\n' + '\n'.join(bad))

    def test_no_new_short_component_class(self):
        new = sorted(c for c in bare_roots() if len(c) <= 2 and c not in SHORT)
        self.assertEqual(new, [], f'new component classes of two characters or fewer: {new}. Give each a prefixed name '
                                  '(for example "nf-q") or put its rules under its page\'s own class.')

    def test_frozen_lists_only_name_classes_still_in_use(self):
        roots = bare_roots()
        self.assertEqual(sorted(SHORT - set(roots)), [], 'remove these from SHORT: no rule starts with them any more')
        self.assertEqual(sorted(set(SHARED) - set(roots) - set(state_classes())), [], 'remove these from SHARED')


if __name__ == '__main__':
    unittest.main(argv=sys.argv[:1], verbosity=1)
