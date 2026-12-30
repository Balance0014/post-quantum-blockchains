"""The light theme is a design of its own (0.7.32, the owner: "in daylight nothing is clear, the colors, the layers and the edges
all fade"). What a reader must be able to tell apart is measured here from the colors themselves, so a later "a little lighter"
fails before it is published; the pages as drawn are measured by tests/e2e/contrast.spec.js.

It also holds the site to one set of stage colors: the badge a project embeds, the attention picture and the color of a phone's
address bar are made from the page's own. The dark theme is written twice in style.css (a chosen one and the system's): the two
must say the same. Run on another copy with PQ_ROOT=<dir>; with PQ_SITE=<built site> the published badges are read too."""
import importlib.util
import os
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(os.environ.get('PQ_ROOT') or Path(__file__).resolve().parents[1])
SITE = os.environ.get('PQ_SITE')
CSS = (ROOT / 'scripts/site/style.css').read_text(encoding='utf-8')


def tokens(block):
    return dict(re.findall(r'(--[\w-]+):([^;]+);', re.sub(r'/\*.*?\*/', '', block, flags=re.S)))


LIGHT = tokens(re.search(r':root\{(.*?)\n\}', CSS, re.S).group(1))
DARK = [tokens(m) for m in re.findall(r':root(?:\[data-theme="dark"\]|:not\(\[data-theme="light"\]\))\{([^}]*--bg:[^}]*)\}', CSS)]


def linear(h):
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))]


def lum(h):
    r, g, b = linear(h)
    return .2126 * r + .7152 * g + .0722 * b


def contrast(a, b):
    x, y = sorted((lum(a), lum(b)), reverse=True)
    return (x + .05) / (y + .05)


def oklab(h):
    r, g, b = linear(h)
    l, m, s = ((.4122214708 * r + .5363325363 * g + .0514459929 * b) ** (1 / 3), (.2119034982 * r + .6806995451 * g + .1073969566 * b) ** (1 / 3),
               (.0883024619 * r + .2817188376 * g + .6299787005 * b) ** (1 / 3))
    return (.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s)


def apart(a, b):
    """How far apart two colors look, in OKLab, times 100."""
    return 100 * sum((x - y) ** 2 for x, y in zip(oklab(a), oklab(b))) ** .5


def t(name):
    return LIGHT['--' + name]


class LightTheme(unittest.TestCase):
    def test_layers_can_be_told_apart(self):
        step = lambda a, b: 100 * abs(oklab(t(a))[0] - oklab(t(b))[0])
        self.assertGreaterEqual(step('surface', 'bg'), 3.5, 'a card against the page')
        self.assertGreaterEqual(step('surface', 'sunk'), 6, 'a sunk part against its card')
        self.assertGreaterEqual(step('bg', 'sunk'), 2.4, 'a sunk part against the page')
        self.assertGreaterEqual(contrast(t('line-2'), t('surface')), 1.9, 'the edge of a button')
        for on in ('surface', 'bg', 'sunk'):
            self.assertGreaterEqual(contrast(t('line-3'), t(on)), 3, f'the edge of a field on --{on} (WCAG 1.4.11)')

    def test_text_reads_on_every_layer(self):
        for on in ('surface', 'bg', 'sunk'):
            for ink, least in (('ink', 12), ('ink-2', 7), ('ink-3', 5.5), ('unk', 5.5), ('ok', 4.9), ('warn', 4.9), ('bad', 4.9), ('accent-ink', 4.9), ('ss-std', 4.9), ('ss-sel', 4.9), ('ss-hash', 4.9),
                               ('ss-var', 4.9), ('nist-r3', 4.9), ('nist-dropped', 4.9)):
                with self.subTest(ink=ink, on=on):
                    self.assertGreaterEqual(round(contrast(t(ink), t(on)), 2), least)
        for ink, on in (('warn', 'warn-bg'), ('bad', 'bad-bg'), ('accent-ink', 'accent-soft')):
            self.assertGreaterEqual(contrast(t(ink), t(on)), 5, f'--{ink} on --{on}')

    def test_stages_are_six_steps_of_one_color(self):
        fills = [t(f's{i}') for i in range(6)]
        self.assertEqual(sorted(fills, key=lum, reverse=True), fills, 'each stage is darker than the one before')
        for i in range(5):
            self.assertGreaterEqual(round(apart(fills[i], fills[i + 1]), 1), 10, f'stage {i} and {i + 1} look alike')
        for i, f in enumerate(fills):
            self.assertGreaterEqual(contrast(f, t(f's{i}-ink')), 4.7, f'the words on stage {i}')  # stage 3 is 4.79: no lighter
        for i in range(3):
            self.assertGreaterEqual(contrast(t(f's{i}-edge'), t('bg')), 3, f'the edge of stage {i}')
        for a in ('att-en', 'att-zh', 'att-o'):
            self.assertGreaterEqual(contrast(t(a), t('surface')), 3, f'--{a} on its card')

    def test_a_field_has_the_edge_of_a_field(self):
        sheet = re.sub(r'/\*.*?\*/', '', CSS, flags=re.S)
        for sel in ('.search input', '.nf-q input', '.vf-r input', '.mk-t textarea', '.pk-s', '.dd-q', '.adr-row input'):
            with self.subTest(field=sel):
                bodies = [b for s, b in re.findall(r'([^{}]+)\{([^{}]*)\}', sheet) if sel in [x.strip() for x in s.split(',')] and re.search(r'border:1px', b)]
                self.assertTrue(bodies, 'the field has a rule with a border')
                self.assertIn('var(--line-3)', bodies[0])

    def test_one_set_of_stage_colors(self):
        sys.path.insert(0, str(ROOT / 'scripts'))
        spec = importlib.util.spec_from_file_location('build_site_light', ROOT / 'scripts/build_site.py')
        b = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(b)
        self.assertEqual(b.embeds.STAGE_BG, [t(f's{i}') for i in range(6)], 'the badges')
        self.assertEqual(b.embeds.STAGE_FG, [t(f's{i}-ink') for i in range(6)], 'the words on the badges')
        self.assertEqual([b.ATT_COL[k] for k in ('en', 'zh', 'other')], [t('att-en'), t('att-zh'), t('att-o')], 'the attention picture')
        if SITE:
            seen = {c for f in (Path(SITE) / 'badges').glob('*.svg') for c in re.findall(r'#[0-9a-f]{6}', f.read_text(encoding='utf-8'))}
            self.assertTrue({t(f's{i}') for i in range(6)} <= seen, 'the published badges carry the page\'s colors')
            self.assertFalse(seen & {'#e5e8ec', '#cfccf1', '#aea7ed', '#8c7de4', '#6b4fd1', '#4c2ba3'}, 'a published badge keeps a color of 0.7.31')

    def test_the_address_bar_has_the_pages_color(self):
        for f in ('scripts/site/page.html', 'scripts/site/app.js', 'scripts/site/sw.js', 'scripts/build_site.py'):
            with self.subTest(file=f):
                src = (ROOT / f).read_text(encoding='utf-8')
                self.assertRegex(src, r'(?:data-theme=light\]\{background:|content="|: ["\'])' + t('bg'), 'the light page color')
                self.assertNotIn('#f8f8fb', src, 'the page color of 0.7.31')

    def test_the_dark_theme_says_the_same_twice(self):
        self.assertEqual(len(DARK), 2)
        self.assertEqual(DARK[0], DARK[1])
        self.assertLessEqual(set(DARK[0]), set(LIGHT))


if __name__ == '__main__':
    unittest.main()
