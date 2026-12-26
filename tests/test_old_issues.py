#!/usr/bin/env python3
"""A patrol issue nobody has looked at is not closed by the next one (scripts/old_issues.py). The end of the workflow's own step is run here
with a stand-in for gh that writes down what it is asked to do.

  python3 -B tests/test_old_issues.py [another patrol.yml]     the second form runs the same case on an older workflow file
"""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FLOW = ROOT / '.github/workflows/patrol.yml'
OWNER, BOT = 'Balance0014', 'github-actions'


def issue(n, *who, title='Patrol 2026-12-%d: for a person to check'):
    return {'number': n, 'title': title % 25 if '%d' in title else title, 'comments': [{'author': {'login': w}, 'body': 'x'} for w in who]}


OPEN = [issue(103, OWNER), issue(102), issue(101, BOT), issue(104, 'a-reader'), issue(105, BOT, OWNER), issue(106, OWNER, title='Stage trigger: X, for a person to check')]


def run(flow, issues, broken=False):
    """(numbers closed, the new issue's text)"""
    text = flow.read_text(encoding='utf-8')
    start = text.index('          { echo ""; echo "Run: $GITHUB_SERVER_URL')
    step = '\n'.join(x[10:] for x in text[start:text.index('\n      - name: Open the monthly re-check issue')].split('\n'))
    with tempfile.TemporaryDirectory() as t:
        t = Path(t)
        (t / 'data.json').write_text(json.dumps(issues), encoding='utf-8')
        # what gh does with --jq is done here for the older file, whose jq picks the titles and prints the numbers
        (t / 'gh').write_text(f'''#!{sys.executable}
import json, re, sys
a = sys.argv[1:]
if a[:2] == ['issue', 'list']:
    if {broken!r}: sys.exit(1)
    d = json.load(open({str(t / 'data.json')!r}))
    print('\\n'.join(str(i['number']) for i in d if re.match(r'^Patrol [0-9-]+: for a person to check$', i['title'])) if '--jq' in a else json.dumps(d))
elif a[:2] == ['issue', 'create']:
    open({str(t / 'new.md')!r}, 'w').write(open(a[a.index('--body-file') + 1]).read()); print('https://github.com/x/y/issues/200')
elif a[:2] == ['issue', 'close']:
    open({str(t / 'closed')!r}, 'a').write(a[2] + '\\n')
''', encoding='utf-8')
        (t / 'gh').chmod(0o755)
        (t / 'today.md').write_text('Something to check.\n', encoding='utf-8')
        env = dict(os.environ, PATH=f"{t}:{os.environ['PATH']}", GITHUB_REPOSITORY_OWNER=OWNER, GITHUB_SERVER_URL='https://github.com', GITHUB_REPOSITORY='x/y', GITHUB_RUN_ID='1')
        p = subprocess.run(['bash', '-e', '-c', f'r={t}; body={t}/today.md\n{step}'], cwd=str(ROOT), env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        if p.returncode:
            raise AssertionError(p.stdout.decode())
        closed = (t / 'closed').read_text().split() if (t / 'closed').exists() else []
        return sorted(int(n) for n in closed), (t / 'new.md').read_text(encoding='utf-8')


class OldIssues(unittest.TestCase):
    def test_only_what_the_owner_has_looked_at_is_closed(self):
        closed, text = run(FLOW, OPEN)
        self.assertEqual(closed, [103, 105])
        self.assertIn('Not looked at yet: #101, #102, #104.', text)
        self.assertIn('Replaces #103, #105 (looked at, closed)', text)
        self.assertNotIn('#106', text)

    def test_one_unread_issue(self):
        closed, text = run(FLOW, [issue(102)])
        self.assertEqual(closed, [])
        self.assertIn('Not looked at yet: #102.', text)
        self.assertNotIn('Replaces', text)

    def test_nothing_open(self):
        closed, text = run(FLOW, [])
        self.assertEqual(closed, [])
        self.assertNotIn('Not looked at', text)

    def test_github_does_not_answer(self):
        """no list, so nothing is closed, and the new issue still opens"""
        closed, text = run(FLOW, OPEN, broken=True)
        self.assertEqual(closed, [])
        self.assertIn('Something to check.', text)


if __name__ == '__main__':
    if len(sys.argv) > 1:
        print('closed by', sys.argv[1], run(Path(sys.argv[1]), OPEN)[0])
        sys.exit(0)
    unittest.main()
