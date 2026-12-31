"""scripts/density.py: the repeated-phrase check finds one fact written in two blocks, ignores the credit line, and the
baseline fails a page that gets denser (python3 -B tests/test_density.py)."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import density  # noqa: E402

PAGE = '''<html><body><main>
<p>Keys made before the fork use the legacy parameter set, broken in 2022.</p>
<p>Timeline: the legacy parameter set, broken in 2022, by a classical attack.</p>
<div class="crd mono">example.org/chains/x/ · data v0.6 · checked 2 Dec 2026</div>
<div class="crd mono">example.org/chains/x/ · data v0.6 · checked 2 Dec 2026</div>
</main></body></html>'''


class Phrases(unittest.TestCase):
    def test_shared_phrase_found_once_and_credit_line_ignored(self):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'index.html'
            f.write_text(PAGE, encoding='utf-8')
            r = density.check_page(f, 'en')
        self.assertEqual(r['phrases'], ['the legacy parameter set, broken in 2022'])

    def test_status_rows_are_a_template_but_real_repeats_still_count(self):
        page = """<html><body><main>
<div>状态：未合并 · 出处 ↗</div><div>状态：未合并 · 出处 ↗</div><div>状态：未合并 · 出处 ↗</div>
<p>第三方合约把币锁到抗量子密钥下，但不改变阶段。</p>
<p>另一处又写：第三方合约把币锁到抗量子密钥下，但不改变阶段。</p>
<div>状态：未合并 · 第三方合约把币锁到抗量子密钥下 · 出处 ↗</div>
</main></body></html>"""
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'index.html'
            f.write_text(page, encoding='utf-8')
            r = density.check_page(f, 'zh')
        self.assertNotIn('状态：未合并 · 出处 ↗', ' | '.join(r['phrases']))
        self.assertFalse([s for s, n in r['repeated'] if '出处 ↗' in s and '第三方' not in s])
        self.assertTrue(any('第三方合约把币锁到抗量子密钥下' in x for x in r['phrases']))
        self.assertTrue(density.is_template_row('Status: Open · Source ↗', 'en'))
        self.assertFalse(density.is_template_row('Status: Open · github.com · Source ↗', 'en'))

    # 0.7.45: the label that opens a row's details is not a sentence; a real one, twice, still is
    def test_the_label_of_a_row_is_not_a_sentence_but_a_real_repeat_is(self):
        for x in ('代码 · 已合并；', 'Research · Plan;', 'Source ↗ Archived ↗', '主网：ECDSA（secp256k1）；'):
            self.assertTrue(density.ROW_LABEL.fullmatch(x), x)
        for x in ('节点从这一版起接受新的签名 · 已合并；', 'The node accepts the new signature · Plan;'):  # only a kind of step may stand before the dot
            self.assertFalse(density.ROW_LABEL.fullmatch(x), x)
        page = '<html><body><main>' + '<p>代码 · 已合并；节点从这一版起接受新的签名。</p>' * 2 + '</main></body></html>'
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'index.html'
            f.write_text(page, encoding='utf-8')
            r = density.check_page(f, 'zh')
        self.assertEqual([x for x, _ in r['repeated']], ['节点从这一版起接受新的签名。'])

    # 12-22: the patrol adds "Archived ↗" after the source link; the row is still the template (the 12-22 patrol failed on Avalanche)
    def test_status_row_with_archived_link_is_a_template(self):
        self.assertTrue(density.is_template_row('Status: Open draft; not merged · Source ↗ Archived ↗', 'en'))
        self.assertTrue(density.is_template_row('状态：未合并的草稿 · 出处 ↗ 存档 ↗', 'zh'))
        self.assertFalse(density.is_template_row('Status: Open draft; not merged · Source ↗ Archived ↗ and more', 'en'))

    def test_a_date_inside_a_sentence_still_counts(self):
        page = """<html><body><main>
<div>原帖 ↗</div><div>原帖 ↗</div>
<p>主网在 2026-11-28 第 1336 纪元开启。</p>
<p>时间线：主网在 2026-11-28 第 1336 纪元开启。</p>
</main></body></html>"""
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'index.html'
            f.write_text(page, encoding='utf-8')
            r = density.check_page(f, 'zh')
        self.assertTrue(any('2026-11-28 第 1336 纪元开启' in x for x in r['phrases']))
        self.assertFalse(density.is_template_row('原帖 ↗ · 本帖核对 2026-11-28', 'zh'), 'the line left the site in 0.7.61')

    # 0.7.4 (12-09): a repeated phrase that is only a date (or the front of one) is not counted; text with a date is
    def test_date_only_repeat_is_not_counted(self):
        blocks = ['网络数据截至 2026-12-09', '数据核对 2026-12-09', '最近一次在 2026-12-07 上线']
        self.assertEqual(density.repeated_phrases(blocks, 10), [])

    # 12-24: a date and a chain's short name head two rows when one chain did two things on one day; a fact after a date still counts
    def test_a_date_with_a_short_name_is_a_label(self):
        self.assertTrue(density.DATE_NAME.fullmatch('2026-12-07树图链'))
        for t in ('2026-12-07 把上限改成两百亿枚', '2026-12-07，树图链', '2026-12-07树图链上线测试网'):
            self.assertFalse(density.DATE_NAME.fullmatch(t), t)

    # 12-22: a date led by 于/在, with an optional time, is still only a date
    def test_date_with_a_preposition_or_time_is_not_counted(self):
        blocks = ['提案于 2026-12-21 改写', '测试网于 2026-12-21 上线', '主网在 2026-12-21 06:30 UTC 升级', '钱包在 2026-12-21 06:30 UTC 更新', '帖数截至 2026-12-21', '市值截至 2026-12-21']
        self.assertEqual(density.repeated_phrases(blocks, 10), [])

    def test_archived_copy_beside_a_source_is_not_an_external_link(self):
        # 12-23 (issue #152): the patrol adds these by itself; one more must never hold back the day's chain data
        a = '<a class="arc" href="https://web.archive.org/web/20261223000000/https://ethereum.org/x">Archived</a>'
        self.assertEqual(density.layout_counts('<main>' + a * 3)['ext_links'], 0)
        self.assertEqual(density.layout_counts('<main>' + a + '<a href="https://ethereum.org/x">x</a>')['ext_links'], 1)

    # 12-23: a new dated row of a timeline carries its own source and does not make the page "denser"; a second link in the row does
    def test_the_source_of_a_timeline_row_is_not_counted(self):
        row = '<li data-d="2026-12-22" class="tl s2"><div class="l2">Status: Open - <a href="https://example.org/1">Source</a>%s</div></li>'
        self.assertEqual(density.layout_counts(row % '')['ext_links'], 0)
        self.assertEqual(density.layout_counts((row % '') * 3)['ext_links'], 0)
        self.assertEqual(density.layout_counts(row % ' <a href="https://example.org/2">More</a>')['ext_links'], 1)
        self.assertEqual(density.layout_counts('<p><a href="https://example.org/1">Source</a></p>')['ext_links'], 1)

    def test_text_with_a_date_repeated_is_reported(self):
        blocks = ['甲：主网于 2026-12-09 启用新签名', '乙：主网于 2026-12-09 启用新签名']
        found = density.repeated_phrases(blocks, 10)
        self.assertTrue(found and any('启用新签名' in p and '2026-12-09' in p for p in found), found)

    def test_same_sentence_twice_is_reported(self):
        s = 'Post-quantum signatures are optional on mainnet for every new account'
        found = density.repeated_phrases([s, 'Note. ' + s], 30)
        self.assertTrue(found, found)
        zh = '主网上的新账户都可以选用抗量子签名'
        self.assertTrue(density.repeated_phrases([zh, '另外，' + zh], 10))

    # 0.7.9 (12-16): on a Chinese page a repeated phrase with no Chinese character is a name; a repeated Chinese one still counts
    def test_latin_name_on_a_chinese_page_is_not_counted(self):
        with tempfile.TemporaryDirectory() as d:
            page = Path(d) / 'index.html'
            page.write_text('<main><p>Akash Network 有了提案</p><p>上月：Akash Network 没动静</p></main>', encoding='utf-8')
            self.assertEqual(density.check_page(page, 'zh')['phrases'], [])
            page.write_text('<main><p>Akash Network 有了抗量子升级的正式提案</p><p>上月：Akash Network 有了抗量子升级的正式提案</p></main>', encoding='utf-8')
            self.assertEqual(len(density.check_page(page, 'zh')['phrases']), 1)

    # 12-31: Dogecoin and Monero, back in the top 20 together, had been a forwarding address recorded with nothing on it
    def test_a_forwarding_address_that_is_a_page_again_is_held_to_its_kind(self):
        none = {k: 0 for k in density.KINDS}
        base = {'en /compare/a-vs-b/': dict(none), 'en /compare/c-vs-d/': {**none, 'long': 2, 'ext_links': 5}, 'zh /compare/c-vs-d/': {**none, 'long': 9}, 'en /fix/': dict(none), 'en /': dict(none)}
        self.assertEqual({k: v for k, v in density.allowed(base, 'en /compare/a-vs-b/').items() if v}, {'long': 2, 'ext_links': 5})
        self.assertEqual(density.allowed(base, 'en /compare/c-vs-d/'), base['en /compare/c-vs-d/'], 'a page that has a record of its own is held to it')
        for k in ('en /fix/', 'en /'):
            self.assertFalse(any(density.allowed(base, k).values()), 'a page that is one of a kind keeps its nought')

    def test_baseline_fails_a_denser_page(self):
        with tempfile.TemporaryDirectory() as d:
            site = Path(d)
            (site / 'index.html').write_text(PAGE, encoding='utf-8')
            base = site / 'base.json'
            base.write_text(json.dumps({'en /': {'long': 9, 'repeated': 9, 'phrases': 0}}), encoding='utf-8')
            run = subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/density.py'), '--site', str(site), '--pages', 'home',
                                  '--baseline', str(base)], capture_output=True, text=True)
        self.assertEqual(run.returncode, 1, run.stdout)
        self.assertIn('phrases 1 > 0', run.stdout)


# 0.7.12 (12-16): X post summaries are not counted among a page's long blocks (new posts come every day); each has its own
# hard limit instead, and everything else on the page is still held to the baseline.
def post(i, text, who='Official A account'):
    return (f'<li><div class="xb"><div class="xh"><b>A</b><span class="xr">({who})</span></div><p>{text}</p>'
            f'<span class="note-small"><a href="https://x.com/a/status/{2000000000000000000 + i}">Post ↗</a></span></div></li>')


def xpage(n_posts=0, own_long=0, posts_text=None):
    own = ''.join(f'<p>Our own long explanation number {k} of this page, written long enough to pass the limit of ninety characters.</p>' for k in range(own_long))
    posts = ''.join(post(i, posts_text or f'Says post-quantum signatures {i} are live on testnet for accounts.') for i in range(n_posts))
    return f'<html><body><main>{own}<ul>{posts}</ul></main></body></html>'


class XPosts(unittest.TestCase):
    def counts(self, html, lang='en'):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'index.html'
            f.write_text(html, encoding='utf-8')
            r = density.check_page(f, lang)
        return len(r['long']), len(r['repeated']), len(r['phrases']), len(r['post_over']), r['posts']

    def cli(self, html, base):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / 'index.html').write_text(html, encoding='utf-8')
            b = Path(d) / 'base.json'
            b.write_text(json.dumps({'en /': dict(zip(('long', 'repeated', 'phrases'), base))}), encoding='utf-8')
            return subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/density.py'), '--site', d, '--pages', 'home', '--baseline', str(b)],
                                  capture_output=True, text=True)

    def test_fifty_more_posts_pass_the_same_baseline(self):
        long_posts = ' '.join(['Says the post-quantum signature design moves a chain to a new key scheme.'] * 3)[:200]
        before = self.counts(xpage(5, 2, long_posts))[:3]
        after = self.counts(xpage(55, 2, long_posts))
        self.assertEqual(after[:3], before)
        self.assertEqual((after[3], after[4]), (0, 55))
        run = self.cli(xpage(55, 2, long_posts), before)
        self.assertEqual(run.returncode, 0, run.stdout)

    def test_one_overlong_post_fails_whatever_the_baseline(self):
        run = self.cli(xpage(3, 0, 'x ' * (density.XPOST_LIMIT['en'] // 2 + 5)), (9, 9, 9))
        self.assertEqual(run.returncode, 1, run.stdout)
        self.assertIn('TOO LONG', run.stdout)
        ok = self.cli(xpage(3, 0, 'y' * density.XPOST_LIMIT['en']), (9, 9, 9))
        self.assertEqual(ok.returncode, 0, ok.stdout)

    def test_one_more_long_block_of_our_own_text_still_fails(self):
        base = self.counts(xpage(20, 2))[:3]
        self.assertEqual(self.cli(xpage(20, 2), base).returncode, 0)
        run = self.cli(xpage(20, 3), base)
        self.assertEqual(run.returncode, 1, run.stdout)
        self.assertIn('long 3 > 2', run.stdout)

    def test_a_post_repeating_our_own_text_counts_but_posts_sharing_words_do_not(self):
        own = 'The chain adds ML-DSA-65 signatures for every account through governance.'
        html = f'<html><body><main><p>{own}</p><ul>{post(1, "Says " + own)}</ul></main></body></html>'
        self.assertEqual(self.counts(html)[2], 1)
        shared = 'the same long phrase shared by two different posts about signatures'
        html2 = f'<html><body><main><ul>{post(1, "Says " + shared)}{post(2, "Also " + shared)}</ul></main></body></html>'
        self.assertEqual(self.counts(html2)[2], 0)



def linked(i, extra=''):
    """A listed X post as the site writes it, with the link to its own original, and anything else inside the post."""
    return (f'<li><span class="when mono">1 Dec 2026</span><div class="xb"><div class="xh"><b>Someone</b></div><p>Says post-quantum work number {i} is under way.</p>'
            f'<span class="note-small"><a href="https://x.com/someone/status/{2130000000000000000 + i}" target="_blank" rel="noopener">Post ↗</a></span>{extra}</div></li>')


class OwnPostLinks(unittest.TestCase):
    """0.7.30 (12-23): a new post carries the link it must have and passes; any other new external link still fails."""
    PAGE = '<html><body><main><p><a href="https://example.org/a">Source</a></p><ol>{}</ol>{}</main></body></html>'

    def run_page(self, html, base):
        with tempfile.TemporaryDirectory() as d:
            site = Path(d) / 'site'
            (site / 'zh').mkdir(parents=True)
            (site / 'index.html').write_text(html, encoding='utf-8')
            b = Path(d) / 'base.json'
            b.write_text(json.dumps({'en /': base}), encoding='utf-8')
            return subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/density.py'), '--site', str(site), '--pages', 'home', '--baseline', str(b)],
                                  capture_output=True, text=True)

    def setUp(self):
        self.base = density.layout_counts(self.PAGE.format(linked(1) + linked(2), ''))
        self.base = {'long': 0, 'repeated': 0, 'phrases': 0, **self.base}
        self.assertEqual(self.base['ext_links'], 1, 'two posts and one other link: only the other link counts')

    def test_a_new_post_with_its_own_link_passes(self):
        r = self.run_page(self.PAGE.format(linked(1) + linked(2) + linked(3), ''), self.base)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_a_new_post_with_a_second_external_link_fails(self):
        for extra in ('<a href="https://example.com/more">More</a>', '<a href="https://x.com/other/status/2140000000000000009">Another post</a>'):
            r = self.run_page(self.PAGE.format(linked(1) + linked(2) + linked(3, extra), ''), self.base)
            self.assertEqual(r.returncode, 1, r.stdout)
            self.assertIn('ext_links 2 > 1', r.stdout)

    def test_a_new_external_link_elsewhere_fails(self):
        for link in ('https://example.com/new', 'https://x.com/someone/status/2130000000000000001'):  # a post's address outside the list of posts counts too
            r = self.run_page(self.PAGE.format(linked(1) + linked(2), f'<p><a href="{link}">New</a></p>'), self.base)
            self.assertEqual(r.returncode, 1, r.stdout)
            self.assertIn('ext_links 2 > 1', r.stdout)

    def test_the_same_post_listed_twice_is_not_free(self):
        self.assertEqual(density.layout_counts(self.PAGE.format(linked(1) + linked(1), ''))['ext_links'], 2)


def entry(i, text, x=False, extra=''):
    """An entry of the stream on /changes/ and /x/ as updCard in app.js writes it."""
    url = f'https://x.com/a/status/{2130000000000000000 + i}' if x else f'https://github.com/a/b/pull/{i}'
    ck = '<div class="upd-ck"><b>Latest step on this chain</b><span>The mainnet turned on post-quantum account signatures (9 Dec)</span><span class="upd-now"><span>Now:</span><span class="badge s4"><b>4</b>Mainnet opt-in</span></span></div>' if x else '<span class="upd-now"><span>Now:</span><span class="badge s4"><b>4</b>Mainnet opt-in</span></span>'
    return (f'<li class="upd {"upd-x" if x else "upd-p"}" id="u-{i}"><div class="upd-h"><a href="/chains/a/" class="upd-c">A chain with a long name</a><span class="upd-k">Post · Official</span></div>'
            f'<p class="upd-t">{text} <a class="upd-src" href="{url}" target="_blank" rel="noopener">Source ↗</a></p>{extra}{ck}</li>')


class StreamEntries(OwnPostLinks):
    """0.7.31 (P209): the day's new entries pass the same baseline, each held to its own limit; the page's own text is counted as before."""
    TEXT = 'Says design {} for post-quantum signatures moves every account of this chain to a new key scheme next year.'

    def setUp(self):
        self.few = ''.join(entry(i, self.TEXT.format(i), i % 2) for i in range(4))
        self.base = {'long': 0, 'repeated': 0, 'phrases': 0, 'ext_links': 1, 'src_alone': 0, 'chips_card': 0}
        r = self.run_page(self.PAGE.format(self.few, ''), self.base)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_a_new_post_with_its_own_link_passes(self):
        r = self.run_page(self.PAGE.format(self.few + ''.join(entry(i, self.TEXT.format(i), i % 2) for i in range(4, 40)), ''), self.base)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_a_new_post_with_a_second_external_link_fails(self):
        r = self.run_page(self.PAGE.format(self.few + entry(9, self.TEXT.format(9), True, '<a href="https://example.com/more">More</a>'), ''), self.base)
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn('ext_links 2 > 1', r.stdout)

    def test_an_overlong_entry_fails_whatever_the_baseline(self):
        for x, limit in ((True, density.XPOST_LIMIT['en']), (False, density.ENTRY_LIMIT['en'])):
            self.assertEqual(self.run_page(self.PAGE.format(entry(1, 'y' * limit, x), ''), self.base).returncode, 0)
            self.assertEqual(self.run_page(self.PAGE.format(entry(1, 'y' * (limit + 1), x), ''), self.base).returncode, 1)

    def test_a_long_block_of_our_own_text_still_fails(self):
        own = '<p>Our own long explanation of this page, written long enough to pass the limit of ninety characters without trouble.</p>'
        r = self.run_page(self.PAGE.format(self.few, own), self.base)
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn('long 1 > 0', r.stdout)

    def test_a_new_external_link_elsewhere_fails(self):
        r = self.run_page(self.PAGE.format(self.few, '<p><a href="https://example.com/new">New</a></p>'), self.base)
        self.assertEqual(r.returncode, 1, r.stdout)

    test_the_same_post_listed_twice_is_not_free = None  # said of the older list



class RaiseBaseline(unittest.TestCase):
    """0.7.31: the daily patrol adds data (a link, a release), so it raises the counts its data raised. The rest of the file,
    kept by hand (the notes, the chosen pages, lower counts), stays as it is."""

    def test_only_what_rose_changes(self):
        zero = dict.fromkeys(density.KINDS, 0)
        base = {'_note': 'why', 'a/ en': dict(zero, ext_links=3, long=2), 'b/ en': {'long': 1}}
        up = density.raised(base, {'a/ en': dict(zero, ext_links=5, long=1), 'b/ en': dict(zero, long=1, chips_card=9), 'new/ en': dict(zero, long=7)})
        self.assertEqual(up, ['a/ en: ext_links 3 -> 5'])
        self.assertEqual(base, {'_note': 'why', 'a/ en': dict(zero, ext_links=5, long=2), 'b/ en': {'long': 1}})

    def test_the_file_is_in_the_form_the_raise_writes(self):
        t = (Path(__file__).resolve().parent / 'density_baseline.json').read_text(encoding='utf-8')
        self.assertEqual(json.dumps(json.loads(t), indent=1, ensure_ascii=False) + '\n', t)


if __name__ == '__main__':
    unittest.main(verbosity=2)
