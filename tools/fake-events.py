#!/usr/bin/env python3
"""Play a scripted Claude Code session into live/fake.jsonl, to watch the office gags end to end.

Open http://localhost:8765/agent-office-doraemon.html?feed=live/fake.jsonl first, then:
  python3 tools/fake-events.py clones3
Scenarios: clones3 clones8 explore2 panic timemachine party mirror permission compact
"""
import itertools
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "live", "fake.jsonl")
SESSION = "fake-%d" % time.time()
ids = itertools.count(1)
EDIT = ("Edit", {"file_path": "/demo/src/app.ts"})
READ = ("Read", {"file_path": "/demo/src/lib.ts"})


def ev(name, **kw):
    return {"hook_event_name": name, "session_id": SESSION, "cwd": "/demo", **kw}


def prompt(text):
    return [(0.5, ev("UserPromptSubmit", prompt=text))]


def stop():
    return [(1.5, ev("Stop"))]


def sub(type_, desc, tools, **extra):
    """One subagent: (dispatch + start), (its tool calls), (its stop)."""
    n = next(ids)
    use, aid = "use%d" % n, "ag%d" % n
    start = [(0.3, ev("PreToolUse", tool_name="Agent", tool_use_id=use,
                      input={"subagent_type": type_, "description": desc, **extra})),
             (0.2, ev("SubagentStart", agent_id=aid, agent_type=type_))]
    work = [(2.5, ev("PreToolUse", agent_id=aid, agent_type=type_, tool_name=t, tool_use_id="t%d" % next(ids), input=i))
            for t, i in tools]
    return start, work, [(1.0, ev("SubagentStop", agent_id=aid, agent_type=type_))]


def crew(*subs):
    """Start everyone, let them all work, then finish them one by one."""
    parts = [sub(*s[:3], **(s[3] if len(s) > 3 else {})) for s in subs]
    return [e for p in parts for e in p[0]] + [e for p in parts for e in p[1]] + [e for p in parts for e in p[2]]


def bash(cmd, wait=1.0, name="PreToolUse"):
    return (wait, ev(name, tool_name="Bash", tool_use_id="t%d" % next(ids), input={"command": cmd}))


SCENARIOS = {
    "clones3": lambda: prompt("แก้สามไฟล์พร้อมกัน") + crew(*[("general-purpose", "แก้ไฟล์ %d" % i, [EDIT, EDIT]) for i in range(1, 4)]) + stop(),
    "clones8": lambda: prompt("แปดงานพร้อมกัน") + crew(*[("general-purpose", "งาน %d" % i, [EDIT]) for i in range(1, 9)]) + stop(),
    "explore2": lambda: prompt("ค้นสองทาง") + crew(("Explore", "ค้น A", [READ]), ("Explore", "ค้น B", [READ]), ("general-purpose", "แก้", [EDIT])) + stop(),
    "panic": lambda: prompt("build พัง") + [bash("npm run build"), bash("npm run build", 2, "PostToolUseFailure"),
                                            bash("npm run build"), bash("npm run build", 2, "PostToolUseFailure")] + stop(),
    "timemachine": lambda: prompt("ย้อนไฟล์") + [bash("git restore src/app.ts"), bash("git restore src/app.ts", 4, "PostToolUse")] + stop(),
    "party": lambda: prompt("งานใหญ่") + crew(("general-purpose", "แก้ 1", [EDIT]), ("general-purpose", "แก้ 2", [EDIT]),
                                              ("Explore", "ค้น", [READ]), ("Plan", "วางแผน", [("TodoWrite", {})])) + stop(),
    "mirror": lambda: prompt("ทำใน worktree") + crew(("general-purpose", "แยก worktree", [EDIT, READ, EDIT, READ, EDIT, READ], {"isolation": "worktree"})) + stop(),
    "permission": lambda: prompt("ขออนุญาต") + [bash("rm -rf build"),
                                                (1, ev("Notification", notification_type="permission_prompt", message="Claude needs your permission to use Bash")),
                                                bash("rm -rf build", 5, "PostToolUse")] + stop(),
    "compact": lambda: prompt("งานยาว") + [(1, ev("PreCompact", trigger="auto")), (6, ev("Stop"))],
}


def main():
    name = sys.argv[1] if len(sys.argv) > 1 else ""
    if name not in SCENARIOS:
        sys.exit("scenarios: " + " ".join(SCENARIOS))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    for wait, e in SCENARIOS[name]():
        time.sleep(wait)
        with open(OUT, "a", encoding="utf-8") as f:
            f.write(json.dumps({**e, "ts": time.time()}, ensure_ascii=False) + "\n")
        print(e["hook_event_name"], e.get("tool_name", ""), flush=True)


if __name__ == "__main__":
    main()
