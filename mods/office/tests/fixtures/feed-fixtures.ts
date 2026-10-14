// Made once from tools/office-hook.py (before it was removed): each hook event and the feed line it wrote, ts left out.
export const FIXTURES: { event: Record<string, unknown>; line: Record<string, unknown> }[] = [
  {
    "event": {
      "hook_event_name": "UserPromptSubmit",
      "session_id": "s1",
      "cwd": "/p",
      "prompt": "  แก้บั๊ก login\nบรรทัดสอง  "
    },
    "line": {
      "hook_event_name": "UserPromptSubmit",
      "session_id": "s1",
      "cwd": "/p",
      "prompt": "แก้บั๊ก login"
    }
  },
  {
    "event": {
      "hook_event_name": "UserPromptSubmit",
      "session_id": "s1",
      "prompt": "   "
    },
    "line": {
      "hook_event_name": "UserPromptSubmit",
      "session_id": "s1",
      "prompt": ""
    }
  },
  {
    "event": {
      "hook_event_name": "UserPromptSubmit",
      "session_id": "s1",
      "prompt": "😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀"
    },
    "line": {
      "hook_event_name": "UserPromptSubmit",
      "session_id": "s1",
      "prompt": "😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀…"
    }
  },
  {
    "event": {
      "hook_event_name": "PreToolUse",
      "session_id": "s1",
      "tool_name": "Read",
      "tool_use_id": "t1",
      "tool_input": {
        "file_path": "/very/long/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/file.ts"
      }
    },
    "line": {
      "hook_event_name": "PreToolUse",
      "session_id": "s1",
      "tool_name": "Read",
      "tool_use_id": "t1",
      "input": {
        "file_path": "…d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/d/file.ts"
      }
    }
  },
  {
    "event": {
      "hook_event_name": "PreToolUse",
      "session_id": "s1",
      "tool_name": "Bash",
      "tool_use_id": "t2",
      "tool_input": {
        "command": "echo xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
        "description": "พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด "
      }
    },
    "line": {
      "hook_event_name": "PreToolUse",
      "session_id": "s1",
      "tool_name": "Bash",
      "tool_use_id": "t2",
      "input": {
        "command": "echo xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx…",
        "description": "พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด พูด…"
      }
    }
  },
  {
    "event": {
      "hook_event_name": "PreToolUse",
      "session_id": "s1",
      "tool_name": "Agent",
      "tool_use_id": "t3",
      "tool_input": {
        "subagent_type": "general-purpose",
        "description": "แก้ไฟล์",
        "isolation": "worktree",
        "prompt": "ignored"
      }
    },
    "line": {
      "hook_event_name": "PreToolUse",
      "session_id": "s1",
      "tool_name": "Agent",
      "tool_use_id": "t3",
      "input": {
        "description": "แก้ไฟล์",
        "subagent_type": "general-purpose",
        "isolation": "worktree"
      }
    }
  },
  {
    "event": {
      "hook_event_name": "PreToolUse",
      "session_id": "s1",
      "tool_name": "Grep",
      "tool_input": {
        "pattern": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ""
      }
    },
    "line": {
      "hook_event_name": "PreToolUse",
      "session_id": "s1",
      "tool_name": "Grep",
      "input": {
        "pattern": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa…"
      }
    }
  },
  {
    "event": {
      "hook_event_name": "PreToolUse",
      "session_id": "s1",
      "tool_name": "TodoWrite",
      "tool_input": {}
    },
    "line": {
      "hook_event_name": "PreToolUse",
      "session_id": "s1",
      "tool_name": "TodoWrite"
    }
  },
  {
    "event": {
      "hook_event_name": "PreToolUse",
      "session_id": "s1",
      "tool_name": "X",
      "tool_input": "not a dict"
    },
    "line": {
      "hook_event_name": "PreToolUse",
      "session_id": "s1",
      "tool_name": "X"
    }
  },
  {
    "event": {
      "hook_event_name": "SubagentStart",
      "session_id": "s1",
      "agent_id": "ag1",
      "agent_type": "Explore"
    },
    "line": {
      "hook_event_name": "SubagentStart",
      "session_id": "s1",
      "agent_id": "ag1",
      "agent_type": "Explore"
    }
  },
  {
    "event": {
      "hook_event_name": "PostToolUseFailure",
      "session_id": "s1",
      "agent_id": "ag1",
      "agent_type": "Explore",
      "tool_name": "Bash",
      "tool_input": {
        "command": "false"
      }
    },
    "line": {
      "hook_event_name": "PostToolUseFailure",
      "session_id": "s1",
      "agent_id": "ag1",
      "agent_type": "Explore",
      "tool_name": "Bash",
      "input": {
        "command": "false"
      }
    }
  },
  {
    "event": {
      "hook_event_name": "Notification",
      "session_id": "s1",
      "notification_type": "permission_prompt",
      "message": "Claude needs your permission xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
    },
    "line": {
      "hook_event_name": "Notification",
      "session_id": "s1",
      "notification_type": "permission_prompt",
      "message": "Claude needs your permission xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx…"
    }
  },
  {
    "event": {
      "hook_event_name": "PreCompact",
      "session_id": "s1",
      "trigger": "auto",
      "custom_instructions": ""
    },
    "line": {
      "hook_event_name": "PreCompact",
      "session_id": "s1",
      "trigger": "auto"
    }
  },
  {
    "event": {
      "hook_event_name": "Stop",
      "session_id": "s1",
      "stop_hook_active": false,
      "transcript_path": "/t.jsonl"
    },
    "line": {
      "hook_event_name": "Stop",
      "session_id": "s1"
    }
  }
]
