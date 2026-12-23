"""An issue opened without the form (by the API or gh) has no label; its title prefix decides what the automatic first check does.
Issue #100 (a correction opened that way) got no reply for 16 hours because both the workflow condition and triage.py looked only at labels."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import triage as T  # noqa: E402


def run(issue, name='issues', action='opened'):
    with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False) as f:
        json.dump({'action': action, 'issue': issue, 'sender': {'type': 'User', 'login': 'someone'}}, f)
    env = dict(os.environ, GITHUB_EVENT_PATH=f.name, GITHUB_EVENT_NAME=name, TRIAGE_DRY_RUN='1')
    out = subprocess.run([sys.executable, '-B', str(ROOT / 'scripts' / 'triage.py')], env=env, capture_output=True, text=True, cwd=ROOT)
    os.unlink(f.name)
    return out.stdout + out.stderr


class TitleStandsInForLabel(unittest.TestCase):
    def test_label_from_title(self):
        self.assertEqual(T.label_from_title({'title': 'Correction: Aere Network', 'labels': []}), 'correction')
        self.assertEqual(T.label_from_title({'title': 'project: Foo (FOO)', 'labels': []}), 'project submission')
        self.assertIsNone(T.label_from_title({'title': 'Correction: x', 'labels': [{'name': 'correction'}]}))
        self.assertIsNone(T.label_from_title({'title': 'Question: x', 'labels': []}))
        self.assertIsNone(T.label_from_title({'title': 'Patrol 2026-12-17: for a person to check', 'labels': []}))

    def test_unlabelled_correction_gets_the_reply(self):
        issue = {'title': 'Correction: Aere Network', 'labels': [], 'number': 100, 'user': {'login': 'someone'},
                 'body': '### Project or algorithm\n\nAere Network\n\n### Primary sources\n\n- https://example.org/a'}
        out = run(issue)
        self.assertNotIn('nothing to do', out)
        self.assertTrue(out.strip())

    def test_any_other_reader_gets_a_first_answer(self):
        """#163 proposed a chain under its own title and waited without an answer"""
        issue = {'title': 'Coverage submission: Foo', 'labels': [], 'number': 163, 'user': {'login': 'someone', 'type': 'User'}, 'body': 'x'}
        self.assertIn('replies within', run(issue))
        for user in ({'login': 'Balance0014', 'type': 'User'}, {'login': 'github-actions[bot]', 'type': 'Bot'}):
            self.assertIn('nothing to do', run(dict(issue, user=user)))

    def test_workflow_condition_reads_the_title(self):
        y = (ROOT / '.github' / 'workflows' / 'triage.yml').read_text(encoding='utf-8')
        self.assertIn("startsWith(github.event.issue.title, 'Correction:')", y)
        self.assertIn("startsWith(github.event.issue.title, 'Project:')", y)
        self.assertIn('github.event.issue.user.login != github.repository_owner', y)


if __name__ == '__main__':
    unittest.main()
