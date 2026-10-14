"""Tests for tools/office-hook.py: run it the way Claude Code does (JSON on stdin) into a temp feed."""
import json
import os
import subprocess
import sys
import tempfile
import unittest

HOOK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools', 'office-hook.py')


def run(stdin):
    with tempfile.TemporaryDirectory() as d:
        out = os.path.join(d, 'events.jsonl')
        p = subprocess.run([sys.executable, HOOK], input=stdin, text=True, capture_output=True,
                           env={**os.environ, 'OFFICE_FEED': out})
        lines = []
        if os.path.exists(out):
            with open(out, encoding='utf-8') as f:
                lines = f.read().splitlines()
        return p, [json.loads(l) for l in lines]


class HookFields(unittest.TestCase):
    def test_keeps_worktree_isolation(self):
        _, evs = run(json.dumps({'hook_event_name': 'PreToolUse', 'tool_name': 'Agent',
                                 'tool_input': {'subagent_type': 'general-purpose', 'isolation': 'worktree'}}))
        self.assertEqual(evs[0]['input']['isolation'], 'worktree')

    def test_keeps_notification_type_and_short_message(self):
        _, evs = run(json.dumps({'hook_event_name': 'Notification', 'notification_type': 'permission_prompt',
                                 'message': 'Claude needs your permission ' + 'x' * 300}))
        self.assertEqual(evs[0]['notification_type'], 'permission_prompt')
        self.assertEqual(len(evs[0]['message']), 160)
        self.assertTrue(evs[0]['message'].endswith('…'))

    def test_keeps_precompact_trigger(self):
        _, evs = run(json.dumps({'hook_event_name': 'PreCompact', 'trigger': 'auto'}))
        self.assertEqual(evs[0]['trigger'], 'auto')

    def test_bad_input_never_fails_or_prints(self):
        p, evs = run('not json')
        self.assertEqual((p.returncode, p.stdout, evs), (0, '', []))


if __name__ == '__main__':
    unittest.main()
