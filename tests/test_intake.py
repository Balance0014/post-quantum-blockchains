#!/usr/bin/env python3
"""Tests for scripts/intake.py: the first check, hostile input, labels, one edited reply, the 36-hour alert.

No network: the page fetcher and the GitHub API are replaced by fakes. Run:  python3 -B tests/test_intake.py
Set SHOW_REPLIES=1 to print the dry-run replies in full."""
import os
import re
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import intake as I  # noqa: E402

NOW = datetime(2026, 12, 17, 3, 0, tzinfo=timezone.utc)
TODAY = NOW.date()


def form(name='Example Chain (EXC)', links='https://example.org/ · https://github.com/example/chain', cat='A blockchain', status='Opt-in on mainnet',
         responsible='Example Labs Ltd', presale='No presale; team kept 10%', mainnet='2026-03-01', src='https://example.org/spec', aff='I work on or for this project'):
    return (f'### Project name and ticker\n\n{name}\n\n### Website and code repository\n\n{links}\n\n### What is it?\n\n{cat}\n\n'
            f'### Deployment status of the post-quantum feature\n\n{status}\n\n### Who is responsible for the project?\n\n{responsible}\n\n'
            f'### Presale and team tokens\n\n{presale}\n\n### Mainnet launch date\n\n{mainnet}\n\n### Primary sources\n\n{src}\n\n'
            f'### Your relationship to the project\n\n{aff}\n')


def zh_form(**kw):
    d = dict(name='示例链 (EXC)', links='https://example.org/ · https://github.com/example/chain', cat='区块链', status='主网可选', responsible='示例实验室', presale='没有预售，团队留了 10%',
             mainnet='2026-03-01', src='https://example.org/spec', aff='我在这个项目')
    d.update(kw)
    return (f"### 项目名称和代码\n\n{d['name']}\n\n### 官网和代码仓库\n\n{d['links']}\n\n### 这是什么？\n\n{d['cat']}\n\n### 抗量子功能部署到哪一步\n\n{d['status']}\n\n"
            f"### 谁负责这个项目？\n\n{d['responsible']}\n\n### 预售和团队留币\n\n{d['presale']}\n\n### 主网上线日期\n\n{d['mainnet']}\n\n### 一手出处\n\n{d['src']}\n\n### 你和这个项目的关系\n\n{d['aff']}\n")


def issue(body, number=501, login='someone', labels=('project submission',)):
    return {'number': number, 'body': body, 'user': {'login': login, 'type': 'User'}, 'labels': [{'name': n} for n in labels],
            'author_association': 'NONE', 'created_at': '2026-12-16T10:00:00Z', 'title': 'Project: x'}


def fetcher_ok(url, want_text=False):
    if 'down.example.org' in url:
        return 'unreachable', ''
    if 'gone.example.org' in url:
        return 'http', ''
    return 'ok', ''


def reply(body, **kw):
    c = I.checks(issue(body, **kw), fetcher=fetcher_ok, today=TODAY)
    c['dups'] = []
    return I.reply_text(issue(body, **kw), c, now=NOW), c


class FakeApi:
    """Records every call. `data` maps a path prefix to what GET returns; `fail` makes a path return None."""
    def __init__(self, issues=(), comments=None, alerts=(), fail=(), events=None):
        self.events = events or {}
        self.calls, self.issues, self.comments, self.alerts, self.fail = [], list(issues), comments or {}, list(alerts), set(fail)
        self.created = []

    def call(self, method, path, body=None, tries=3):
        self.calls.append((method, path, body))
        if any(f in path for f in self.fail):
            return None
        if method == 'POST' and path == '/issues':
            self.created.append(body)
            return {'number': 900 + len(self.created)}
        return {}

    def pages(self, path, limit=5):
        if any(f in path for f in self.fail):
            return None
        if path.startswith('/issues?state=open'):
            return self.issues
        if path.startswith('/issues?state=all'):
            return self.alerts
        m = re.match(r'/issues/(\d+)/comments', path)
        if m:
            return self.comments.get(int(m.group(1)), [])
        m = re.match(r'/issues/(\d+)/events', path)
        if m:
            return self.events.get(int(m.group(1)), [])
        return []


class Reply(unittest.TestCase):
    def test_normal_project(self):
        t, c = reply(form())
        if os.environ.get('SHOW_REPLIES'):
            print('\n----- normal -----\n' + t)
        self.assertIn(I.MARK, t)
        self.assertIn('pqb-verify-501', t)
        self.assertIn('3 of 3 opened', t)
        self.assertIn('all filled in', t)
        self.assertIn('2026-03-01', t)
        self.assertIn('which is 291 days ago', t)
        self.assertIn('status: received', t)
        self.assertNotIn('@', t)

    def test_missing_materials(self):
        t, c = reply(form(responsible='_No response_', presale='', mainnet='soon', links='', src=''))
        if os.environ.get('SHOW_REPLIES'):
            print('\n----- missing -----\n' + t)
        self.assertIn('Required answers missing', t)
        self.assertIn('who is responsible', t)
        self.assertIn('Links: none found', t)
        self.assertIn('status: waiting for material', t)
        self.assertEqual(I.wanted_label(c), 'status: waiting for material')

    def test_short_mainnet(self):
        t, _ = reply(form(mainnet='2026-12-01'))
        self.assertIn('16 days ago', t)
        self.assertIn('2027-03-01', t)

    def test_impersonation(self):
        t, c = reply(form(name='Solana (SOL)', links='https://github.com/solana-labs/solana'))
        if os.environ.get('SHOW_REPLIES'):
            print('\n----- impersonation -----\n' + t)
        self.assertIn('possible match', t)
        self.assertIn('Solana', t)
        self.assertNotIn('is now listed', t)
        # a look-alike name with mixed scripts is flagged for a person
        t2, c2 = reply(form(name='Sоlana (SОL)'))  # Cyrillic o
        self.assertTrue(c2['mixed'])
        self.assertIn('mixes characters', t2)

    def test_chinese(self):
        t, c = reply(zh_form())
        if os.environ.get('SHOW_REPLIES'):
            print('\n----- chinese -----\n' + t)
        self.assertTrue(c['zh'])
        self.assertIn('自动回复', t)
        self.assertIn('必填项：都已填写', t)
        self.assertIn('pqb-verify-501', t)
        self.assertIn('已收到', t)
        for w in ('安全', '防量子', '买入', '卖出', '目标价', '抄底', '稳赚'):
            self.assertNotIn(w, t)

    def test_banned_words_english(self):
        t, _ = reply(form())
        for w in ('safe', 'safely', 'safety', 'guarantee', 'quantum-proof', 'unhackable', 'unbreakable', ' buy', ' sell', 'price target'):
            self.assertNotIn(w, t.lower(), w)

    def test_unreachable_is_not_a_failure(self):
        t, c = reply(form(links='https://down.example.org/ https://gone.example.org/page', src=''))
        self.assertIn('we will try again', t)
        self.assertIn('did not open', t)
        # a site that is down does not make the submission "waiting for material"
        self.assertEqual([s for _, s in c['links']], ['retry', 'not_found'])

    def test_a_page_the_submitter_says_is_closed(self):
        """12-30, #232: "market.html now returns HTTP 404" was the point of the submission, and the issue was marked as waiting for material."""
        u = 'https://gone.example.org/market.html'
        for say in (f'The shop was shut down. {u} now returns HTTP 404 and the docs are updated.', f'Prior issue (shut down on 2026-12-26 ({u} now returns 404)', f'{u} has been removed', f'{u} 已下线'):
            t, c = reply(form(links='https://example.org/', src=say))
            self.assertIn((u, 'said'), c['links'], say)
            self.assertNotIn('links_open', I.gaps(c), say)
            self.assertNotIn('did not open', t, say)
        # not said, said of another link, or the opposite: still missing
        for say in (u, f'{u} — our explorer', f'{u} https://gone.example.org/old was removed', f'{u}\nThe old site was removed', f'{u} is our site. The old one was removed', f'{u} is not closed'):
            _, c = reply(form(links='https://example.org/', src=say))
            self.assertIn((u, 'not_found'), c['links'], say)
            self.assertIn('links_open', I.gaps(c), say)

    def test_a_link_on_x_is_not_missing_material(self):
        t, c = reply(form(responsible='The team https://x.com/example'))
        self.assertEqual(I.wanted_label(c), 'status: received')
        self.assertIn('a person looks at it', t)
        self.assertIn('3 of 3 opened', t)

    def test_down_site_only(self):
        _, c = reply(form(links='https://down.example.org/', src=''))
        self.assertNotIn('links_open', I.gaps(c))

    def test_resource_and_testnet(self):
        t, _ = reply(form(cat='Wallet or library', mainnet='none', status='Testnet'))
        self.assertIn('resources list', t)
        t2, _ = reply(form(status='Testnet', mainnet='none'))
        self.assertIn('testnet only', t2)

    def test_no_mainnet_yet_is_an_answer(self):
        """0.7.53: the form says to write "none" or "not yet"; both were taken for an empty or an unreadable date, and the issue was marked as waiting for material."""
        for x in ('none', 'not yet', '无', '还没有'):
            _, c = reply(form(status='Testnet', mainnet=x))
            self.assertEqual(c['mainnet']['state'], 'none', x)
            self.assertNotIn('mainnet', I.gaps(c), x)
            self.assertNotIn('mainnet_date', I.gaps(c), x)


class Hostile(unittest.TestCase):
    def check_clean(self, body):
        t, c = reply(body)
        self.assertNotRegex(t, r'(?<![`\w])@\w')       # no active mention
        self.assertNotIn('<script', t.lower())
        self.assertNotIn('javascript:', t.lower())
        self.assertLess(len(t), 9000)
        return t

    def test_script_and_html(self):
        self.check_clean(form(name='<script>alert(1)</script> Chain', responsible='<img src=x onerror=alert(1)>'))
        pass

    def test_mentions_are_not_active(self):
        body = form(name='@Balance0014 @octocat Chain (EXC)', src='ping @everyone @org/team')
        t = self.check_clean(body)
        # the name appears only inside a code span, if at all
        for m in re.finditer(r'@\w+', t):
            before = t[:m.start()]
            self.assertEqual(before.count('`') % 2, 1, f'mention outside a code span: {m.group(0)}')

    def test_overlong_text(self):
        t = self.check_clean(form(name='A' * 100000 + ' (EXC)', src='x' * 200000, responsible='y' * 90000))
        self.assertLess(len(t), 6000)

    def test_malicious_and_private_links(self):
        links = ' '.join(['http://example.org/a', 'https://127.0.0.1/', 'https://localhost/x', 'https://169.254.169.254/latest/meta-data/',
                          'https://[::1]/', 'https://10.0.0.5/', 'https://192.168.1.1/', 'https://2130706433/', 'https://0x7f000001/',
                          'https://x.com/a', 'https://twitter.com/a', 'https://t.co/abc', 'https://www.reddit.com/r/x', 'https://user:pw@example.org/',
                          'https://example.org:8443/', 'https://intranet.corp/', 'https://metadata.google.internal/', 'ftp://example.org/', 'javascript:alert(1)'])
        called = []

        def spy(url, want_text=False):
            called.append(url)
            return 'ok', ''
        c = I.checks(issue(form(links=links, src='')), fetcher=spy, today=TODAY)
        self.assertEqual(called, [])
        t = I.reply_text(issue(form(links=links, src='')), c, now=NOW)
        self.assertNotIn('is now listed', t)
        self.assertTrue(all(s in ('skipped', 'not_https', 'x') for _, s in c['links']))

    def test_only_public_https_is_requested(self):
        called = []

        def spy(url, want_text=False):
            called.append(url)
            return 'ok', ''
        I.checks(issue(form(links='https://example.org/a https://github.com/x/y', src='')), fetcher=spy, today=TODAY)
        self.assertEqual(called, ['https://example.org/a', 'https://github.com/x/y'])

    def test_many_links_capped(self):
        links = ' '.join(f'https://example.org/p{i}' for i in range(60))
        called = []

        def spy(url, want_text=False):
            called.append(url)
            return 'ok', ''
        c = I.checks(issue(form(links=links, src='')), fetcher=spy, today=TODAY)
        self.assertEqual(len(called), I.MAX_LINKS)
        self.assertEqual(c['extra_links'], 60 - I.MAX_LINKS)

    def test_blank_form_and_deleted_headings(self):
        for body in ('', None, '### Project name and ticker\n\n', 'just some words, no form at all', '### Mainnet launch date\n\n9999-99-99\n\n###',
                     '\x00\x01‮' * 50, '###\n###\n###'):
            t, c = reply(body or '')
            self.assertIn(I.MARK, t)
            self.assertEqual(I.wanted_label(c), 'status: waiting for material')

    def test_ssrf_host_checks(self):
        for h in ('127.0.0.1', 'localhost', '10.1.1.1', '172.16.0.1', '192.168.0.1', '169.254.169.254', '0.0.0.0', '::1', '[::1]', 'fe80::1', 'fd00::1',
                  '2130706433', '0x7f000001', 'a.local', 'foo.internal', 'nodot', 'x.com', 'api.x.com', 'reddit.com', '100.64.0.1', ''):
            self.assertFalse(I.host_ok(h), h)
        for h in ('example.org', 'github.com', 'raw.githubusercontent.com', '8.8.8.8', 'sub.domain.example.co.uk'):
            self.assertTrue(I.host_ok(h), h)

    def test_fetch_never_connects_to_blocked(self):
        for u in ('https://127.0.0.1/', 'https://x.com/a', 'http://example.org/', 'https://localhost/'):
            self.assertEqual(I.fetch(u)[0], 'blocked', u)


class Fetch(unittest.TestCase):
    """The real fetch(), with the network replaced: redirects and names that resolve to private addresses are refused."""
    def run_fetch(self, url, resolver, responses):
        class R:
            def __init__(s, st, loc=None): s.status, s._l = st, loc
            def getheader(s, n): return s._l
            def read(s, n): return b'hello pqb-verify-1'
        class C:
            seen = []
            def __init__(s, host, ip, **kw): C.seen.append((host, ip))
            def request(s, *a, **k): pass
            def getresponse(s): return R(*responses.pop(0))
            def close(s): pass
        old = (I.resolve, I._Conn)
        I.resolve, I._Conn = resolver, C
        try:
            return I.fetch(url, True), C.seen
        finally:
            I.resolve, I._Conn = old

    def test_redirect_to_private_is_refused(self):
        r, seen = self.run_fetch('https://example.org/', lambda h: '93.184.216.34', [(302, 'https://127.0.0.1/admin')])
        self.assertEqual(r[0], 'blocked')
        self.assertEqual(len(seen), 1)

    def test_redirect_to_http_is_refused(self):
        r, _ = self.run_fetch('https://example.org/', lambda h: '93.184.216.34', [(301, 'http://example.org/')])
        self.assertEqual(r[0], 'blocked')

    def test_name_resolving_to_private_is_refused(self):
        r, seen = self.run_fetch('https://evil.example.org/', lambda h: None, [(200, None)])
        self.assertEqual(r[0], 'blocked')
        self.assertEqual(seen, [])

    def test_connects_to_the_checked_address_and_reads_text(self):
        r, seen = self.run_fetch('https://example.org/x', lambda h: '93.184.216.34', [(200, None)])
        self.assertEqual(r[0], 'ok')
        self.assertIn('pqb-verify-1', r[1])
        self.assertEqual(seen, [('example.org', '93.184.216.34')])

    def test_redirect_loop_ends(self):
        r, _ = self.run_fetch('https://example.org/', lambda h: '93.184.216.34', [(302, 'https://example.org/')] * 10)
        self.assertEqual(r[0], 'unreachable')


class Labels(unittest.TestCase):
    def test_label_set_and_swapped(self):
        api = FakeApi()
        cur = [{'name': 'project submission'}, {'name': 'status: received'}]
        ok = I.set_status_label(api, {'number': 5}, 'status: waiting for material', cur)
        self.assertTrue(ok)
        posts = [c for c in api.calls if c[0] == 'POST' and c[1].endswith('/issues/5/labels')]
        self.assertEqual(posts[0][2], {'labels': ['status: waiting for material']})
        self.assertTrue(any(c[0] == 'DELETE' and 'status%3A%20received' in c[1] for c in api.calls))

    def test_a_person_set_label_is_never_touched(self):
        api = FakeApi()
        cur = [{'name': 'status: pending listing'}]
        I.set_status_label(api, {'number': 5}, 'status: received', cur)
        self.assertEqual([c for c in api.calls if '/issues/5/labels' in c[1]], [])


class Events(unittest.TestCase):
    def ev(self, action='opened', sender='someone', author='someone', body=None, **kw):
        i = issue(body or form(), login=author)
        i.update(kw)
        return {'action': action, 'issue': i, 'sender': {'login': sender, 'type': 'User'}}

    def run_event(self, event, name='issues', comments=None, existing=None):
        api = FakeApi(comments={501: comments or []})
        posted = []
        orig = I.keep_reply
        I.keep_reply = lambda a, n, text: (posted.append(text), 'posted')[1]
        try:
            I.handle_event(event, name, api, fetcher=fetcher_ok)
        finally:
            I.keep_reply = orig
        return posted, api

    def test_normal_open_posts_once(self):
        posted, api = self.run_event(self.ev())
        self.assertEqual(len(posted), 1)

    def test_bot_and_maintainer_ignored(self):
        for ev in (self.ev(sender='github-actions[bot]'), self.ev(author='Balance0014', sender='Balance0014'),
                   self.ev(author='dependabot[bot]', sender='dependabot[bot]')):
            posted, api = self.run_event(ev)
            self.assertEqual(posted, [])
            self.assertEqual(api.calls, [])

    def test_edit_by_someone_else_ignored(self):
        posted, _ = self.run_event(self.ev(action='edited', sender='stranger'))
        self.assertEqual(posted, [])

    def test_comment_by_someone_else_ignored(self):
        ev = self.ev()
        ev['comment'] = {'user': {'login': 'stranger'}}
        posted, _ = self.run_event(ev, name='issue_comment')
        self.assertEqual(posted, [])

    def test_author_comment_with_new_link_updates_reply(self):
        ev = self.ev(body=form(links=''))
        ev['comment'] = {'user': {'login': 'someone'}}
        comments = [{'user': {'login': 'someone', 'type': 'User'}, 'body': 'Here: https://example.org/site https://github.com/example/chain', 'created_at': '2026-12-16T12:00:00Z'}]
        posted, _ = self.run_event(ev, name='issue_comment', comments=comments)
        self.assertEqual(len(posted), 1)
        self.assertIn('3 of 3 opened', posted[0])

    def test_keep_reply_edits_existing_not_new(self):
        mine = {'id': 77, 'user': {'login': I.BOT}, 'body': I.MARK + '\nold'}
        api = FakeApi(comments={5: [mine]})
        self.assertEqual(I.keep_reply(api, 5, I.MARK + '\nnew'), 'edited')
        self.assertEqual([c[0] for c in api.calls], ['PATCH'])
        api2 = FakeApi(comments={5: [mine]})
        self.assertEqual(I.keep_reply(api2, 5, I.MARK + '\nold'), 'same')
        self.assertEqual(api2.calls, [])
        # a stranger quoting our marker is not our reply
        fake = {'id': 78, 'user': {'login': 'stranger'}, 'body': I.MARK + '\nspoof'}
        api3 = FakeApi(comments={5: [fake]})
        self.assertEqual(I.keep_reply(api3, 5, I.MARK + '\nx'), 'posted')

    def test_github_read_failure_posts_nothing(self):
        api = FakeApi(fail=('/comments',))
        self.assertIsNone(I.keep_reply(api, 5, 'x'))
        self.assertEqual([c for c in api.calls if c[0] in ('POST', 'PATCH')], [])


def at(hours_ago):
    return (NOW - timedelta(hours=hours_ago)).strftime('%Y-%m-%dT%H:%M:%SZ')


class Alert(unittest.TestCase):
    def sub(self, n, hours, login='someone', assoc='NONE', labels=('project submission',)):
        i = issue(form(), number=n, login=login)
        i['created_at'] = at(hours)
        i['author_association'] = assoc
        i['labels'] = [{'name': x} for x in labels]
        return i

    def run_daily(self, api):
        class Fake(I.datetime):
            @classmethod
            def now(cls, tz=None):
                return NOW
        old = I.datetime
        I.datetime = Fake
        try:
            I.daily(api, fetcher=fetcher_ok)
        finally:
            I.datetime = old

    def test_alert_after_36_hours_not_before(self):
        api = FakeApi(issues=[self.sub(1, 35), self.sub(2, 37)])
        self.run_daily(api)
        self.assertEqual(len(api.created), 1)
        self.assertIn('#2', api.created[0]['title'])

    def test_alert_never_quotes_the_submission(self):
        i = self.sub(3, 40)
        i['body'] = form(name='SECRET-NAME-123 <b>x</b> @victim')
        api = FakeApi(issues=[i])
        self.run_daily(api)
        text = api.created[0]['title'] + api.created[0]['body']
        self.assertNotIn('SECRET-NAME', text)
        self.assertNotIn('@victim', text)
        self.assertNotRegex(text, r'(?<![`\w])@\w')

    def test_alert_not_duplicated(self):
        key = (NOW - timedelta(hours=40)).strftime('%Y%m%d%H%M')
        old = {'number': 80, 'state': 'open', 'user': {'login': I.BOT}, 'title': 'Submission waiting for a reply: #4', 'body': f'x <!-- pqb-alert:4:{key} -->'}
        api = FakeApi(issues=[self.sub(4, 40)], alerts=[old])
        self.run_daily(api)
        self.assertEqual(api.created, [])
        self.run_daily(api)
        self.assertEqual(api.created, [])

    def step_after_ours(self, *later, events=None, fail=(), labels=('project submission', 'status: waiting for material')):
        """#236: a full form, our answer and our label "waiting for material" by hand; then what the daily run does to the label."""
        i = self.sub(236, 14, labels=labels)
        ours = {'user': {'login': 'Balance0014', 'type': 'User'}, 'author_association': 'OWNER', 'created_at': at(3), 'body': 'Please send ...'}
        robot = {'login': I.BOT, 'type': 'Bot'}
        ev = events or [{'event': 'labeled', 'actor': robot, 'label': {'name': 'status: received'}, 'created_at': at(14)},
                        {'event': 'labeled', 'actor': {'login': 'Balance0014', 'type': 'User'}, 'label': {'name': 'status: waiting for material'}, 'created_at': at(3)},
                        {'event': 'unlabeled', 'actor': {'login': 'Balance0014', 'type': 'User'}, 'label': {'name': 'status: received'}, 'created_at': at(3)}]
        api = FakeApi(issues=[i], comments={236: [ours, *later]}, events={236: ev}, fail=fail)
        self.run_daily(api)
        texts = [c[2]['body'] for c in api.calls if c[0] == 'POST' and c[1] == '/issues/236/comments']
        return [c for c in api.calls if '/issues/236/labels' in c[1]], texts

    def test_a_step_we_set_by_hand_stays_until_the_submitter_adds_something(self):
        moved, texts = self.step_after_ours()
        self.assertEqual(moved, [], 'the daily run changed a label a person had set')
        self.assertIn('**status: waiting for material**', texts[0], 'and its reply names the step that is on the issue')
        mine = {'user': {'login': 'someone', 'type': 'User'}, 'author_association': 'NONE', 'created_at': at(1), 'body': 'Here it is: https://example.org/more'}
        moved, texts = self.step_after_ours(mine)
        self.assertEqual(moved[0][2], {'labels': ['status: received']}, 'the submitter answered: worked out again')
        self.assertIn('**status: received**', texts[0])
        moved, _ = self.step_after_ours({**mine, 'user': {'login': 'passer-by', 'type': 'User'}})
        self.assertEqual(moved, [], "somebody else's words are not the submitter's")

    def test_a_step_the_program_set_is_still_worked_out_every_day(self):
        moved, _ = self.step_after_ours(events=[{'event': 'labeled', 'actor': {'login': I.BOT, 'type': 'Bot'}, 'label': {'name': 'status: waiting for material'}, 'created_at': at(3)}])
        self.assertEqual(moved[0][2], {'labels': ['status: received']})

    def test_an_unread_history_changes_nothing(self):
        self.assertEqual(self.step_after_ours(fail=('/events',)), ([], []))

    def test_alert_closes_on_reply(self):
        old = {'number': 80, 'state': 'open', 'user': {'login': I.BOT}, 'title': 'Submission waiting for a reply: #5', 'body': 'x'}
        reply_c = {'user': {'login': 'Balance0014', 'type': 'User'}, 'author_association': 'OWNER', 'created_at': at(1), 'body': 'hi'}
        api = FakeApi(issues=[self.sub(5, 40)], comments={5: [reply_c]}, alerts=[old])
        self.run_daily(api)
        self.assertTrue(any(c[0] == 'PATCH' and c[1] == '/issues/80' and c[2].get('state') == 'closed' for c in api.calls))
        self.assertEqual(api.created, [])

    def test_alert_closes_when_issue_closed(self):
        old = {'number': 80, 'state': 'open', 'user': {'login': I.BOT}, 'title': 'Submission waiting for a reply: #6', 'body': 'x'}
        api = FakeApi(issues=[], alerts=[old])
        self.run_daily(api)
        self.assertTrue(any(c[0] == 'PATCH' and c[1] == '/issues/80' for c in api.calls))

    def test_bots_and_maintainer_issues_ignored(self):
        api = FakeApi(issues=[self.sub(7, 90, login='dependabot[bot]'), self.sub(8, 90, login='Balance0014', assoc='OWNER')])
        api.issues[0]['user']['type'] = 'Bot'
        self.run_daily(api)
        self.assertEqual(api.created, [])

    def test_github_errors_do_not_alert(self):
        api = FakeApi(issues=[self.sub(9, 90)], fail=('/comments',))
        self.run_daily(api)
        self.assertEqual(api.created, [])
        api2 = FakeApi(issues=[self.sub(9, 90)], fail=('/issues?state=open',))
        self.run_daily(api2)
        self.assertEqual(api2.created, [])
        self.assertEqual([c for c in api2.calls if c[0] != 'GET'], [])

    def test_answered_thread_waits_again_after_new_message(self):
        i = self.sub(10, 100)
        cs = [{'user': {'login': 'Balance0014', 'type': 'User'}, 'author_association': 'OWNER', 'created_at': at(60), 'body': 'q'},
              {'user': {'login': 'someone', 'type': 'User'}, 'author_association': 'NONE', 'created_at': at(40), 'body': 'a'}]
        w = I.pending_wait(i, cs)
        self.assertIsNotNone(w)
        self.assertAlmostEqual((NOW - w[0]).total_seconds() / 3600, 40, delta=0.1)

    def test_bot_comments_do_not_count_as_a_reply(self):
        i = self.sub(11, 50)
        cs = [{'user': {'login': I.BOT, 'type': 'Bot'}, 'author_association': 'NONE', 'created_at': at(49), 'body': 'auto'}]
        self.assertIsNotNone(I.pending_wait(i, cs))

    def test_nothing_is_closed_or_chased(self):
        """Owner decision (spec section 10): no reminder and no auto-close, however long a submission waits for material."""
        i = self.sub(12, 24 * 40)
        i['body'] = form(responsible='')
        cs = [{'user': {'login': 'Balance0014', 'type': 'User'}, 'author_association': 'OWNER', 'created_at': at(24 * 39), 'body': 'q'}]
        api = FakeApi(issues=[i], comments={12: cs})
        self.run_daily(api)
        self.assertFalse(any(c[0] == 'PATCH' and c[1] == '/issues/12' for c in api.calls))
        # the only comment the program may write is the receipt itself
        self.assertTrue(all((c[2] or {}).get('body', '').startswith(I.MARK) for c in api.calls if c[0] == 'POST' and c[1] == '/issues/12/comments'))

    def test_only_the_time_changed_means_no_edit(self):
        a = I.MARK + '\nbody\nLast checked: 2026-12-17 03:00 UTC.'
        b = I.MARK + '\nbody\nLast checked: 2026-12-18 03:00 UTC.'
        api = FakeApi(comments={5: [{'id': 1, 'user': {'login': I.BOT}, 'body': a}]})
        self.assertEqual(I.keep_reply(api, 5, b), 'same')
        self.assertEqual(api.calls, [])

    def test_receipt_says_how_many_replies(self):
        t, _ = reply(form())
        self.assertIn('only automatic reply', t)
        t2, _ = reply(zh_form())
        self.assertIn('唯一一条自动回复', t2)

    def test_receipt_is_short_and_makes_one_promise(self):
        # the receipt: thanks, one time promise, the rules link, the check lines, one verification sentence, one line on adding material
        t, _ = reply(form())
        head = t.split('**Automatic checks**')[0]
        self.assertLessEqual(len(head.split()), 90)
        self.assertEqual(t.count('within'), 1)
        self.assertNotIn('2 days', t)
        for w in ('appeal', 'recommendation', 'rating', 'received, waiting'):
            self.assertNotIn(w, t)
        self.assertIn('listing/', t)
        t2, _ = reply(zh_form())
        self.assertNotIn('received', t2.replace('status: received', ''))  # no label legend: the step is named once, with its Chinese word
        self.assertIn('（已收到）', t2)

    def test_no_close_when_nothing_missing(self):
        api = FakeApi(issues=[self.sub(13, 24 * 15)])
        self.run_daily(api)
        self.assertFalse(any(c[0] == 'PATCH' and c[1] == '/issues/13' for c in api.calls))


class Misc(unittest.TestCase):
    def test_workflow_triggers_are_minimal(self):
        t = (Path(__file__).resolve().parents[1] / '.github/workflows/triage.yml').read_text()
        self.assertIn('types: [opened, edited]', t)
        self.assertIn('types: [created]', t)
        self.assertIn('issues: write', t)
        self.assertNotIn('pull-requests', t)
        self.assertNotIn('contents: write', t)
        self.assertIn("github.event.sender.type != 'Bot'", t)
        self.assertIn('github.event.comment.user.login == github.event.issue.user.login', t)

    def test_alert_text_is_numbers_only(self):
        t = I.alert_text(12, 40.6)
        self.assertNotIn('@', t)
        self.assertIn('40 hours', t)

    def test_review_lines_do_not_raise_for_top200(self):
        self.assertIsInstance(I.review_lines(), list)


class PagesNameTheForm(unittest.TestCase):
    """0.7.42: the listing page told an older chain to choose "needs upgrade", an option the form does not have. What a page puts in quotes
    after "choose" (or 选) must be an option of a form in that language, and the field it names must be one of the form's own."""
    def test_an_option_a_page_names_is_in_the_form(self):
        import json
        root = Path(__file__).resolve().parents[1]
        forms = {lang: [p.read_text(encoding='utf-8') for p in (root / '.github/ISSUE_TEMPLATE').glob('*.yml') if p.stem.endswith('-zh') == (lang == 'zh')] for lang in ('en', 'zh')}
        asks = {'en': re.compile(r'(?:under "([^"]+)", )?[Cc]hoose "([^"]+)"'), 'zh': re.compile(r'(?:「([^」]+)」一栏)?选「([^」]+)」')}
        seen = 0

        def walk(x, where):
            nonlocal seen
            for k, v in (x.items() if isinstance(x, dict) else enumerate(x) if isinstance(x, list) else ()):
                if isinstance(v, str) and k in asks:
                    for field, option in asks[k].findall(v):
                        seen += 1
                        self.assertTrue(any(f'- {option}\n' in t and (not field or f'label: {field}\n' in t) for t in forms[k]), f'{where}: no form has the option "{option}" ({field or "any field"})')
                else:
                    walk(v, where)
        for p in sorted((root / 'data/pages').glob('*.json')):
            walk(json.loads(p.read_text(encoding='utf-8')), p.name)
        self.assertGreaterEqual(seen, 2, 'the listing page names an option in both languages')


if __name__ == '__main__':
    unittest.main()
