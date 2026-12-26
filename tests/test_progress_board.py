"""0.7.32: the post-quantum progress board and the pictures of the dated updates say what the data says.

The board compares the largest chains by market cap, whichever they are, with the same cells for each: nothing in it is chosen
or typed by hand. Each update's picture and post name the chains and what changed for each; "2 chains changed" says nothing.
Run: python3 -B tests/test_progress_board.py"""
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
sys.path.insert(0, str(ROOT / 'tests'))
import build_site as B  # noqa: E402
import built  # noqa: E402
import share as S  # noqa: E402
import steps as STEPS  # noqa: E402

# our own stage names and the words no picture carries (tests/test_share_words.py; 分阶段, "in phases", is an ordinary word)
# 0.7.39: a step has one name everywhere, so an image may say Mainnet opt-in; a text that leaves the site says beside it what that means
JARGON = re.compile(r'\bstages? ?\d|\bsafe|\bsecur|阶段\s*\d|原生抗量子|安全|后量子|opt[- ]?in\b(?!” \(mainnet supports it, off by default\))|mainnet default(?!” \(used by default\))|主网可选(?!”（主网已支持，要自己开启）)|主网默认(?!”（默认就用）)', re.I)
COUNT_ONLY = re.compile(r'^\W*(?:\d+ blockchains? changed|\d+ 条链有变化)', re.I)


def say(lang, facts):
    src = f'const lang = {json.dumps(lang)};\n{(ROOT / "scripts/site/say.js").read_text(encoding="utf-8")}\nconst fs = require("fs");\n' \
          'process.stdout.write(JSON.stringify(JSON.parse(fs.readFileSync(process.argv[2], "utf8")).map((f) => { const o = PQSay.of(f); return { ...o, plain: PQSay.plain(o.h), faults: PQSay.faults(o) }; })));'
    with tempfile.TemporaryDirectory() as tmp:
        (Path(tmp) / 's.js').write_text(src, encoding='utf-8')
        (Path(tmp) / 'f.json').write_text(json.dumps(facts, ensure_ascii=False), encoding='utf-8')
        run = subprocess.run(['node', str(Path(tmp) / 's.js'), str(Path(tmp) / 'f.json')], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr
        return json.loads(run.stdout)


class ProgressBoard(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.views = B.site_views()[4]
        cls.by = {v['id']: v for v in cls.views}
        cls.site = built.site()
        cls.jobs = {j['file']: j for j in json.loads((cls.site / 'og' / 'jobs.json').read_text(encoding='utf-8'))['jobs']}

    def board(self, lang):
        return self.jobs[f'board/{lang}.png']

    def test_every_deploy_draws_the_board_in_both_languages_at_a_fixed_address(self):
        for lang in ('en', 'zh'):
            job = self.board(lang)
            self.assertEqual((job['lang'], job['job']['kind'], job['job']['size'], job['job']['path']), (lang, 'board', 'board', ''))
        cards = (ROOT / 'scripts/site/cards.js').read_text(encoding='utf-8')
        import og_cards as O
        self.assertIn(f"board: [{O.SIZES['board'][0]}, {O.SIZES['board'][1]}]", cards, 'the deploy checks the size the page draws')
        app = (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8')
        self.assertIn('const BOARD_IMG = `board/${lang}.png`', app, 'the maker names the address the deploy draws')

    def test_the_chains_are_the_largest_by_market_cap_and_nothing_else(self):
        ranked = [v['id'] for v in sorted((v for v in self.views if v.get('rank') is not None), key=lambda v: v['rank'])]
        for lang in ('en', 'zh'):
            self.assertEqual([r['id'] for r in self.board(lang)['job']['f']['rows']], ranked[:S.BOARD_N])
        self.assertGreaterEqual(S.BOARD_N, 5, 'several chains side by side')

    def test_every_cell_is_the_data_the_chain_page_shows(self):
        steps = STEPS.load()['chains']
        for lang in ('en', 'zh'):
            f = self.board(lang)['job']['f']
            for r in f['rows']:
                v, who = self.by[r['id']], f"{lang} {r['id']}"
                self.assertEqual((r['n'], r['s']), (S.mini(v, lang)['n'], v['stage']), who)
                self.assertEqual(r['l'][0], v['latest']['date'], who)
                if v['latest'].get('checked'):
                    self.assertEqual(r['l'][1], '', who)
                else:  # the page's own sentence; only the chain's name at its start may be left out, the row shows it
                    full = S.plain_word(S._one(v['latest'].get('news') or v['latest'], lang))
                    self.assertTrue(r['l'][1] and full[-len(r['l'][1]) + 1:] == r['l'][1][1:], f'{who}: {r["l"][1]!r} is not {full!r}')
                    self.assertRegex(full[:len(full) - len(r['l'][1])], r'^$|^' + re.escape(S.mini(v, lang)['n']) + r"(?:['’]s |\s*的?\s*)$", who)
                g = STEPS.goal_of(steps.get(r['id'], {}), lang, f['d'])
                self.assertEqual(r.get('g'), {k: x for k, x in g.items() if k != 'u'} if g else None, who)
                if g:
                    self.assertTrue(r['g']['t'] and r['g']['b'], f'{who}: a date and who set it')

    def test_any_chain_fits_the_same_row(self):
        """The five change with the market: every ranked chain gives a whole row, in the site's plain words."""
        for lang in ('en', 'zh'):
            ranked = sorted((v for v in self.views if v.get('rank') is not None), key=lambda v: v['rank'])
            for i in range(0, len(ranked) - S.BOARD_N, S.BOARD_N):
                f = S.board_facts([dict(v, rank=k + 1) for k, v in enumerate(ranked[i:i + S.BOARD_N])], lang, self.board('en')['job']['f']['d'])
                self.assertEqual(len(f['rows']), S.BOARD_N)
                o = say(lang, [f])[0] if i < 15 else None
                if o:
                    self.assertEqual(o['faults'], [])
                    for r in f['rows']:
                        self.assertIn(r['n'], o['post'])
                for r in f['rows']:
                    self.assertTrue(r['n'] and 0 <= r['s'] <= 5, r)
                    # a sentence the picture may not carry stops here, with the data, not at the deploy that would draw it
                    self.assertFalse(JARGON.search(re.sub(r'post-quantum security', '', ' '.join([(r.get('l') or ['', ''])[1], *(str(x) for x in (r.get('g') or {}).values())]))), r)
                    self.assertEqual('l' in r, bool((self.by[r['id']].get('latest') or {}).get('date')), r)

    def test_the_maker_page_carries_the_same_record_the_deploy_draws(self):
        for lang in ('en', 'zh'):
            page = (self.site / ('' if lang == 'en' else 'zh') / 'make' / 'index.html').read_text(encoding='utf-8')
            f = json.dumps(self.board(lang)['job']['f']['rows'][0], ensure_ascii=False, separators=(',', ':'))
            self.assertIn(f.replace('<', '\\u003c'), page.replace('": ', '":').replace(', "', ',"'), lang)


class Updates(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.views = B.site_views()[4]
        cls.by = {v['id']: v for v in cls.views}
        cls.jobs = [j for j in json.loads((built.site() / 'og' / 'jobs.json').read_text(encoding='utf-8'))['jobs'] if j['job'].get('f', {}).get('t') == 'iss']
        cls.log = {p.stem: json.loads(p.read_text(encoding='utf-8')) for p in (ROOT / 'data/changes').glob('*.json')}

    def test_every_update_has_its_picture_and_names_what_changed(self):
        self.assertEqual({(j['lang'], j['rel'].rstrip('/').split('/')[-1]) for j in self.jobs}, {(lang, s) for lang in ('en', 'zh') for s in self.log})
        for lang in ('en', 'zh'):
            jobs = [j for j in self.jobs if j['lang'] == lang]
            for j, o in zip(jobs, say(lang, [j['job']['f'] for j in jobs])):
                f, slug = j['job']['f'], j['rel'].rstrip('/').split('/')[-1]
                who, c = f'{lang} {slug}', self.log[slug]
                self.assertEqual(o['faults'], [], who)
                self.assertEqual(f['n'], len(c['chains']), who)
                self.assertEqual(len(f['rows']), min(f['n'], S.ISSUE_MAX), who)
                self.assertFalse(COUNT_ONLY.search(o['plain']) or COUNT_ONLY.search(o['post']), f'{who}: only a count: {o["plain"]}')
                self.assertIn(f['rows'][0]['n'], o['post'], f'{who}: the post names no chain')
                for r in f['rows']:
                    self.assertTrue(r.get('m') or r.get('x'), f'{who}: {r["id"]} does not say what changed')
                    self.assertNotEqual(r['n'], r['id'] if r['id'] in self.by and self.by[r['id']]['name'] != r['id'] else None, who)
                    self.assertFalse(JARGON.search(r.get('x', '')), f'{who}: {r.get("x")}')
                self.assertFalse(JARGON.search(re.sub('Mainnet (?:opt-in|default)|主网(?:可选|默认)', '', o['plain'])), f'{who}: {o["plain"]}')  # an image may carry a step's name
                self.assertFalse(JARGON.search(o['post']), f'{who}: {o["post"]}')
                # the marks tests/e2e/share.spec.js keeps out of every post ("PR #1199" would be shown as a tag)
                self.assertNotRegex(o['post'], r'[「」『』【】→#…]|——|https?:', who)

    def test_a_stage_change_is_shown_as_the_two_steps_and_comes_first(self):
        n = 0
        for j in self.jobs:
            f, slug = j['job']['f'], j['rel'].rstrip('/').split('/')[-1]
            moved = [r for r in f['rows'] if r.get('m')]
            self.assertEqual(f['rows'][:len(moved)], moved, slug)
            for r in moved:
                self.assertTrue(any([h.get('from'), h['to']] == r['m'] and h['date'] <= f['d'] for h in self.by[r['id']]['history']), f"{slug}: {r['id']} {r['m']} is not in its stage history")
                n += 1
            # an update that says a chain's stage changed shows it
            said = {g['chain'] for g in self.log[slug]['chains'] if re.search(r'\bstage (\d) (?:to|→) (?!\1)\d', S._one(g.get('short'), 'en'), re.I)}
            shown = {r['id'] for r in S.issue_rows(self.log[slug], {}, self.by, 'en') if r.get('m')}
            self.assertLessEqual({i for i in said if i in self.by}, shown, slug)
        self.assertGreater(n, 20)


if __name__ == '__main__':
    unittest.main(verbosity=2)
