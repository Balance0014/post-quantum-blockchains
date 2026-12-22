"""scripts/content_watch.py (patrol, 12-18): a cited pull request or proposal file whose content changed with no change of
state. The case it was written for: BNB's BEP-736, rewritten on 12-17 from ML-DSA-44 to ML-DSA-65 + SLH-DSA-SHA2-128s.
Offline: every GitHub call is replaced."""
import base64
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import content_watch as C  # noqa: E402
import patrol  # noqa: E402

PATCH = '\n'.join(['@@ -10,3 +10,4 @@', ' ## Signature', '-Validators sign with ML-DSA-44 (pk 1312 bytes).',
                   '+Validators sign with ML-DSA-65 and SLH-DSA-SHA2-128s.', '+Parameters (n=16, h=63, d=7, a=12, k=14).',
                   '+An unrelated sentence about gas.', '-Another unrelated line.'])


def chain(cid, repo, *urls, also=()):
    return {'id': cid, 'name': cid, 'code': {'repo': repo, 'also': list(also)},
            'milestones': [{'name': 'x', 'source_url': urls[0], 'extra_sources': list(urls[1:])}] if urls else []}


class Targets(unittest.TestCase):
    def test_what_is_followed(self):
        t = C.targets([
            chain('bnb', 'bnb-chain/bsc', 'https://github.com/bnb-chain/BEPs/pull/736', 'https://github.com/bnb-chain/BEPs/blob/master/BEPs/BEP-736.md'),
            chain('aptos', 'aptos-labs/aptos-core', 'https://github.com/aptos-labs/aptos-core/pull/18000'),
            chain('eth', 'ethereum/go-ethereum', 'https://eips.ethereum.org/EIPS/eip-8141', 'https://github.com/random/other/pull/5'),
            {'id': 'w', 'name': 'w', 'watch': [{'type': 'file', 'repo': 'bitcoin/bips', 'path': 'bip-0360.mediawiki'}]}])
        self.assertEqual(t['pull:bnb-chain/BEPs#736'], ('pull', 'bnb-chain/BEPs', '736'))
        self.assertIn('file:bnb-chain/BEPs/BEPs/BEP-736.md', t)
        self.assertIn('pull:aptos-labs/aptos-core#18000', t)  # a code repository
        self.assertIn('file:ethereum/EIPs/EIPS/eip-8141.md', t)
        self.assertIn('file:bitcoin/bips/bip-0360.mediawiki', t)
        self.assertNotIn('pull:random/other#5', t)  # neither a proposal repository nor a code repository

    def test_the_real_data_follows_bep_736(self):
        chains = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']
        t = C.targets(chains)
        self.assertIn('pull:bnb-chain/BEPs#736', t)
        self.assertGreater(len(t), 50)


class Lines(unittest.TestCase):
    def test_schemes_and_parameters_are_picked_out_of_a_patch(self):
        keep, gone, new = C.changed_lines(PATCH.splitlines())
        self.assertEqual(len(keep), 3)
        self.assertEqual(gone, ['ML-DSA-44'])
        self.assertEqual(new, ['ML-DSA-65', 'SLH-DSA-SHA2-128s'])
        self.assertTrue(any('n=16' in ln for ln in keep))  # a parameter tuple
        self.assertFalse(any('gas' in ln or 'unrelated' in ln for ln in keep))

    def test_other_schemes_and_tuples(self):
        keep, _, new = C.changed_lines(['+Falcon-512 and Falcon 1024, XMSS^MT, LMS, UOV, MAYO, SHRINCS', '+(8, 16, 4)', '+plain'])
        self.assertEqual(len(keep), 2)
        for s in ('Falcon-512', 'Falcon-1024', 'XMSS^MT', 'LMS', 'UOV', 'MAYO', 'SHRINCS'):
            self.assertIn(s, new)

    def test_file_headers_and_blank_lines_are_not_lines(self):
        self.assertEqual(C.changed_lines(['--- a', '+++ ML-DSA b', '+', ' ML-DSA context'])[0], [])


class Compare(unittest.TestCase):
    def fake_gh(self, table):
        def gh(path):
            for k, v in table.items():
                if k in path:
                    if isinstance(v, Exception):
                        raise v
                    return v, {}
            raise RuntimeError('HTTP Error 404: unexpected ' + path)
        return gh

    def run_explain(self, table, kind='pull', what='736'):
        real = patrol.gh
        patrol.gh = self.fake_gh(table)
        try:
            return C.explain(kind, 'bnb-chain/BEPs', what, 'a' * 40, 'b' * 40)
        finally:
            patrol.gh = real

    def test_a_pull_request_rewrite_has_a_compare_link_and_the_scheme_lines(self):
        d = self.run_explain({'compare/': {'files': [{'patch': PATCH}]}})
        self.assertEqual(d['link'], f"https://github.com/bnb-chain/BEPs/compare/{'a' * 40}...{'b' * 40}")
        self.assertEqual((d['out'], d['in']), (['ML-DSA-44'], ['ML-DSA-65', 'SLH-DSA-SHA2-128s']))
        self.assertEqual(len(d['lines']), 3)

    def test_a_force_pushed_pull_request_falls_back_to_its_files_and_says_so(self):
        d = self.run_explain({'compare/': RuntimeError('HTTP Error 404: Not Found'), '/files': [{'patch': PATCH}]})
        self.assertIn('force-push', d['note'])
        self.assertEqual(d['link'], 'https://github.com/bnb-chain/BEPs/pull/736/files')
        self.assertEqual(len(d['lines']), 3)

    def test_a_file_change_is_a_diff_of_the_two_blobs(self):
        def blob(text):
            return {'content': base64.b64encode(text.encode()).decode()}
        d = self.run_explain({'blobs/' + 'a' * 40: blob('Sign with ML-DSA-44\nfoo\n'), 'blobs/' + 'b' * 40: blob('Sign with ML-DSA-65\nfoo\n')},
                             'file', 'BEPs/BEP-736.md')
        self.assertEqual((d['out'], d['in']), (['ML-DSA-44'], ['ML-DSA-65']))
        self.assertIn('commits/HEAD/BEPs/BEP-736.md', d['link'])

    def test_a_failed_detail_lookup_still_reports_the_change(self):
        d = self.run_explain({'compare/': RuntimeError('timed out')})
        self.assertIn('could not read what changed', d['note'])
        self.assertTrue(d['link'].endswith('/pull/736'))

    def test_a_change_without_a_scheme_line_says_so(self):
        d = self.run_explain({'compare/': {'files': [{'patch': '+a typo fix'}]}})
        self.assertIn('no changed line names a scheme', d['note'])


class Find(unittest.TestCase):
    T = {'pull:bnb-chain/BEPs#736': ('pull', 'bnb-chain/BEPs', '736'), 'file:bitcoin/bips/bip-0360.mediawiki': ('file', 'bitcoin/bips', 'bip-0360.mediawiki')}

    def run_find(self, old, now):
        return C.find_changes(self.T, old, lambda kind, repo, what, o: now[f'{kind}:{repo}#{what}' if kind == 'pull' else f'file:{repo}/{what}'] if not isinstance(
            now[f'{kind}:{repo}#{what}' if kind == 'pull' else f'file:{repo}/{what}'], Exception) else (_ for _ in ()).throw(now[f'{kind}:{repo}#{what}' if kind == 'pull' else f'file:{repo}/{what}']), lambda s: None)

    def test_first_run_only_records(self):
        new, rows, failed = self.run_find({}, {'pull:bnb-chain/BEPs#736': 'a1', 'file:bitcoin/bips/bip-0360.mediawiki': 'f1'})
        self.assertEqual((len(new), rows, failed), (2, [], []))

    def test_a_changed_sha_is_listed_a_same_one_is_not(self):
        old = {'pull:bnb-chain/BEPs#736': 'a1', 'file:bitcoin/bips/bip-0360.mediawiki': 'f1'}
        _, rows, _ = self.run_find(old, {'pull:bnb-chain/BEPs#736': 'a2', 'file:bitcoin/bips/bip-0360.mediawiki': 'f1'})
        self.assertEqual([(k, o, n) for k, o, n in rows], [('pull:bnb-chain/BEPs#736', 'a1', 'a2')])

    def test_a_merge_with_the_same_head_is_not_a_content_change(self):
        _, rows, _ = self.run_find({'pull:bnb-chain/BEPs#736': 'a1', 'file:bitcoin/bips/bip-0360.mediawiki': 'f1'},
                                   {'pull:bnb-chain/BEPs#736': 'merged:a1', 'file:bitcoin/bips/bip-0360.mediawiki': 'f1'})
        self.assertEqual(rows, [])

    def test_a_failed_lookup_is_named_and_keeps_its_old_sha(self):
        old = {'pull:bnb-chain/BEPs#736': 'a1', 'file:bitcoin/bips/bip-0360.mediawiki': 'f1'}
        new, rows, failed = self.run_find(old, {'pull:bnb-chain/BEPs#736': RuntimeError('HTTP Error 403'), 'file:bitcoin/bips/bip-0360.mediawiki': 'f2'})
        self.assertEqual(new['pull:bnb-chain/BEPs#736'], 'a1')
        self.assertEqual([k for k, _ in failed], ['pull:bnb-chain/BEPs#736'])
        self.assertEqual(len(rows), 1)

    def test_a_merged_pull_request_is_not_read_again(self):
        real = patrol.gh
        patrol.gh = lambda p: (_ for _ in ()).throw(AssertionError('no request expected'))
        try:
            self.assertEqual(C.read('pull', 'a/b', '1', 'merged:abc'), 'merged:abc')
        finally:
            patrol.gh = real

    def test_a_file_that_moved_is_gone_not_a_change(self):
        new, rows, _ = self.run_find({'file:bitcoin/bips/bip-0360.mediawiki': 'f1', 'pull:bnb-chain/BEPs#736': 'a1'},
                                     {'pull:bnb-chain/BEPs#736': 'a1', 'file:bitcoin/bips/bip-0360.mediawiki': 'gone'})
        self.assertEqual(rows, [])
        self.assertEqual(new['file:bitcoin/bips/bip-0360.mediawiki'], 'gone')


class Run(unittest.TestCase):
    def test_exit_codes_state_and_report(self):
        with tempfile.TemporaryDirectory() as t:
            t = Path(t)
            (t / 'chains.json').write_text(json.dumps({'chains': [chain('bnb', 'bnb-chain/bsc', 'https://github.com/bnb-chain/BEPs/pull/736')]}))
            (t / 'state.json').write_text(json.dumps({'content': {'pull:bnb-chain/BEPs#736': 'a' * 40}, 'code': {'checked': {'x/y': '2026-12-17'}}}))
            real_tok, real_gh = patrol.gh_token, patrol.gh
            patrol.gh_token = lambda: None
            patrol.gh = lambda p: ({'files': [{'patch': PATCH}]}, {})
            try:
                code = C.main(['--data', str(t / 'chains.json'), '--state', str(t / 'state.json'), '--write', '--report', str(t / 'r.md')],
                              read_fn=lambda k, r, w, o: 'b' * 40, sleep=lambda s: None)
            finally:
                patrol.gh_token, patrol.gh = real_tok, real_gh
            self.assertEqual(code, 1)
            report = (t / 'r.md').read_text()
            self.assertIn('ML-DSA-44', report)
            self.assertIn('SLH-DSA-SHA2-128s', report)
            self.assertIn('/compare/' + 'a' * 40 + '...' + 'b' * 40, report)
            st = json.loads((t / 'state.json').read_text())
            self.assertEqual(st['content']['pull:bnb-chain/BEPs#736'], 'b' * 40)
            self.assertEqual(st['code']['checked'], {'x/y': '2026-12-17'})  # the merged-code watch's block is kept


class Workflow(unittest.TestCase):
    def test_the_patrol_runs_it_keeps_its_state_and_puts_its_report_in_the_issue(self):
        wf = (ROOT / '.github' / 'workflows' / 'patrol.yml').read_text(encoding='utf-8')
        self.assertIn('scripts/content_watch.py --write --report "$RUNNER_TEMP/content.md"', wf)
        self.assertRegex(wf, r'(?:\[ -s "\$r/content\.md" \] && \{[^}]*content\.md|for x in [a-z ]*\bcontent\b[a-z ]*; do\s+\[ -s "\$r/\$x\.md" \] && \{[^}]*\$x\.md)')  # one line each, or the loop over the report names (12-22)
        self.assertIn('data/content-state.json', wf.split('git add', 1)[1].split('\n', 1)[0])


if __name__ == '__main__':
    unittest.main(verbosity=2)
