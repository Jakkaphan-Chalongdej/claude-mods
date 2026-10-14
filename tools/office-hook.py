#!/usr/bin/env python3
"""Claude Code hook -> Doraemon Office event feed.

Reads one hook event (JSON on stdin) and appends a trimmed copy as one line to
live/events.jsonl next to this project, which agent-office-doraemon.html polls.
Only the fields the office needs are kept (paths, commands and prompts are cut
short). It never blocks or fails Claude Code: any error is swallowed and the
script always exits 0 without printing anything.
"""
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("OFFICE_FEED") or os.path.join(HERE, "..", "live", "events.jsonl")   # OFFICE_FEED: tests only
MAX_BYTES = 400_000   # when the feed grows past this, keep only the newest lines
KEEP_LINES = 1500

TOOL_FIELDS = {        # tool_input fields worth showing, and how much of each
    "file_path": 160, "path": 160, "notebook_path": 160, "pattern": 120,
    "command": 160, "description": 120, "subagent_type": 60, "url": 160, "query": 120, "isolation": 20,
}


PATH_FIELDS = {"file_path", "path", "notebook_path"}


def trim(value, n, keep_end=False):
    s = str(value)
    if len(s) <= n:
        return s
    return "…" + s[-(n - 1):] if keep_end else s[: n - 1] + "…"   # paths keep their file name


def main():
    data = json.load(sys.stdin)
    ev = {"ts": time.time()}
    for k in ("hook_event_name", "session_id", "agent_id", "agent_type", "tool_name", "tool_use_id", "cwd",
              "notification_type", "trigger"):
        if data.get(k):
            ev[k] = data[k]
    if data.get("message"):
        ev["message"] = trim(data["message"], 160)
    tool_input = data.get("tool_input") or {}
    if isinstance(tool_input, dict):
        picked = {k: trim(tool_input[k], n, k in PATH_FIELDS) for k, n in TOOL_FIELDS.items() if tool_input.get(k)}
        if picked:
            ev["input"] = picked
    if data.get("prompt"):
        ev["prompt"] = trim(data["prompt"].strip().splitlines()[0] if data["prompt"].strip() else "", 200)

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "a", encoding="utf-8") as f:
        f.write(json.dumps(ev, ensure_ascii=False) + "\n")

    if os.path.getsize(OUT) > MAX_BYTES:
        with open(OUT, encoding="utf-8") as f:
            lines = f.readlines()[-KEEP_LINES:]
        with open(OUT, "w", encoding="utf-8") as f:
            f.writelines(lines)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass
    sys.exit(0)
