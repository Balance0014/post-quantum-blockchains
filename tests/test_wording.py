#!/usr/bin/env python3
"""scripts/validate.py keeps the 0.7.3 wording (data/retired-terms.json): the Chinese word 档 is written 阶段, and a retired
interface or data word does not come back. This runs both checks on small fixtures, offline, and on the real repository.

  python3 -B tests/test_wording.py
"""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
sys.path.insert(0, str(ROOT / 'tests'))
import built  # noqa: E402
import validate as V  # noqa: E402

TERMS = [{'term': 'Coverage', 'match': 'exact', 'now': 'Availability'},
         {'term': '评档方法', 'match': 'contains', 'now': '方法说明'},
         {'term': '覆盖', 'match': 'exact', 'now': '可用范围'}]


class DangRule(unittest.TestCase):
    """档 on its own is an error; 文档, 存档, 归档 and 档案 are other words."""
    def test_stage_words_fail(self):
        for text in ('第 3 档', '档位', '评档方法', '升档', '共六档', '最高一档'):
            self.assertTrue(V.dang_errors(text, 'x.json'), text)

    def test_other_words_pass(self):
        for text in ('官方文档写了什么', '存档页面', '归档的旧版本', '档案馆', '阶段 3 · 测试网'):
            self.assertEqual(V.dang_errors(text, 'x.json'), [], text)

    def test_error_names_the_file_and_line(self):
        errs = V.dang_errors('阶段 2\n第 3 档\n', 'data/chains.json')
        self.assertEqual(len(errs), 1)
        self.assertTrue(errs[0].startswith('data/chains.json:2:'), errs)


class RetiredTerms(unittest.TestCase):
    def test_exact_matches_a_whole_string_only(self):
        self.assertTrue(V.retired_hits(['Coverage'], TERMS, 'app.js'))
        self.assertEqual(V.retired_hits(['Coverage of the weekly patrol', 'temporalCoverage', '覆盖全部 12 个参数集'], TERMS, 'app.js'), [])
        self.assertTrue(V.retired_hits(['覆盖'], TERMS, 'app.js'))

    def test_contains_matches_inside_a_string(self):
        self.assertTrue(V.retired_hits(['见评档方法'], TERMS, 'app.js'))

    def test_new_words_pass(self):
        self.assertEqual(V.retired_hits(['Availability', '可用范围', '方法说明'], TERMS, 'app.js'), [])

    def test_hit_names_the_new_word(self):
        self.assertIn('Availability', V.retired_hits(['Coverage'], TERMS, 'app.js')[0])


class Repository(unittest.TestCase):
    """The checks over a small repository on disk, archive/ left out; then the real one."""
    def make(self, files):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        base = {'data/retired-terms.json': json.dumps({'terms': TERMS}), 'data/chains.json': '{}', 'scripts/site/app.js': ''}
        for rel, text in {**base, **files}.items():
            (root / rel).parent.mkdir(parents=True, exist_ok=True)
            (root / rel).write_text(text, encoding='utf-8')
        return root

    def test_clean_repository_passes(self):
        self.assertEqual(V.wording_errors(self.make({'scripts/site/app.js': 'const a = { th_cov: "Availability", d: "第一阶段" };'})), [])

    def test_a_retired_interface_word_fails(self):
        errs = V.wording_errors(self.make({'scripts/site/app.js': 'const a = { th_cov: "Coverage" };'}))
        self.assertTrue(any('Coverage' in e and 'app.js' in e for e in errs), errs)

    def test_a_retired_data_word_fails(self):
        errs = V.wording_errors(self.make({'data/chains.json': json.dumps({'chains': [{'x': {'en': 'Coverage', 'zh': '覆盖'}}]})}))
        self.assertTrue(any('data/chains.json' in e and '覆盖' in e for e in errs), errs)

    def test_dang_in_the_data_fails_and_in_archive_does_not(self):
        errs = V.wording_errors(self.make({'data/chains.json': json.dumps({'zh': '第 3 档'}, ensure_ascii=False),
                                           'archive/v/0.7.3/data/chains.json': json.dumps({'zh': '第 3 档'}, ensure_ascii=False)}))
        self.assertEqual(len([e for e in errs if '档' in e]), 1, errs)
        self.assertTrue(any(e.startswith('data/chains.json') for e in errs), errs)

    def test_the_retired_list_itself_may_name_old_words(self):
        self.assertEqual(V.wording_errors(self.make({})), [])

    def test_the_real_repository_is_clean(self):
        self.assertEqual(V.wording_errors(ROOT), [])

    def test_no_retired_sentence_is_on_a_built_page(self):
        """0.7.61: 17 sentences about our own work ("not counted as a milestone", "this post checked 24 December") stood on every chain page. A page puts
        such a sentence together from pieces, so the built pages are read, both languages, every page."""
        terms = json.loads((ROOT / 'data/retired-terms.json').read_text(encoding='utf-8'))['terms']
        site = built.site()
        pages = [f for f in sorted(site.rglob('*.html')) if 'archive' not in f.relative_to(site).parts]
        self.assertGreater(len(pages), 2 * 146)
        errs = [e for f in pages for e in V.page_hits(f.read_text(encoding='utf-8'), terms, f.relative_to(site).as_posix())]
        self.assertEqual(errs[:20], [], f'{len(errs)} in all')

    def test_the_page_check_sees_a_sentence_that_comes_back(self):
        terms = json.loads((ROOT / 'data/retired-terms.json').read_text(encoding='utf-8'))['terms']
        page = lambda x: f'<html><body data-tip="查询于 2026-12-30"><main><p>{x}</p></main></body></html>'
        for x in ('抗量子功能要链在运行才有意义。', '<b>现在在这</b> <span>2026-12-27 核对</span> Whitechain 的代码库', '最新区块 <span>#56,576,675</span> · 区块时间 02:52 UTC', '提案（不算里程碑） · 状态：未合并',
                  '代码 · 状态：已合并', 'Code · Status: Merged', '<b>Here now</b> <span>checked 27 Dec 2026</span> No post-quantum', 'Post ↗ · this post checked 9 Dec 2026', '我们 2026-12-26 查过：项目方没有',
                  'Dash 称密钥已改用 ML-DSA。<span class="own">（项目自己说的）</span>', 'Dash says its keys moved to ML-DSA. <span class="own">(Project statement)</span>', 'Starknet：阶段 4，主网可选。默认：ECDSA',
                  'Mantle: stage 1, research. Mainnet: ECDSA', '37 条定了上主网的日子，7 条只定了更早一步（提案或测试网）的日子', '默认关闭，我们没有查过。'):
            self.assertTrue(V.page_hits(page(x), terms, 'p'), x)
        for x in ('提案 · 未合并', '最新区块 <span>#56,576,675</span>（2026-12-30）', '代码库里都没有抗量子计划（2026-12-27 查）。', 'Block data comes only from the project\'s own node or explorer.',
                  'Cellframe 发布了节点 5.8 正式版。<span class="own">（项目自己说的）</span>', 'Dash 称密钥已改用 ML-DSA。</p><p>Foo 主网上线。（项目自己说的）', '默认关闭，没有查过。', '<th>Starknet</th><td>阶段 4，主网可选</td>'):
            self.assertEqual(V.page_hits(page(x), terms, 'p'), [], x)

    def test_the_real_list_has_no_stale_new_word(self):
        # a word that is both retired and the new word of another entry would fail the site itself
        terms = json.loads((ROOT / 'data/retired-terms.json').read_text(encoding='utf-8'))['terms']
        retired = {t['term'] for t in terms}
        for t in terms:
            self.assertNotIn(t['now'], retired, t)


if __name__ == '__main__':
    unittest.main()
