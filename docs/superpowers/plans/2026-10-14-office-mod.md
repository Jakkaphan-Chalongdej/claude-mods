# Office Mod Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** mod `office` ที่ติดตั้งครั้งเดียวแล้วได้ feed ของ Doraemon Office (แทน `office-hook.py`), คำสั่ง `/office` ที่เปิด server และเบราว์เซอร์ให้ และ status line สรุปว่าใครทำอะไร

**Architecture:** mod แบบ function hooks ใน `mods/office/` (marketplace `custom-claude-mods`) แยกเป็น 3 ไฟล์ตามหน้าที่: `feed.ts` (event → บรรทัด feed, ต่อท้ายไฟล์ผ่าน `sh`), `status.ts` (reducer สถานะทีม + ข้อความ status line, ฟังก์ชันบริสุทธิ์), `server.ts` (`/office`: เช็ก/เปิด server, เปิดเบราว์เซอร์) โดย `register.ts` ต่อทั้งหมดเข้ากับ event `classic.*`, `session.start/end` และ `command.run`

**Tech Stack:** Claude Code function hooks (TypeScript, `claude-code` / `claude-code/testing`), `claude plugin validate|test|install`, python3 `http.server`

**Spec:** `docs/superpowers/specs/2026-10-14-office-mod-design.md`

## Global Constraints

- mod อยู่ที่ `mods/office/` ชื่อ `office`, version `0.1.0`, ลงใน `mods/.claude-plugin/marketplace.json`
- hooks module รันในสภาพแวดล้อมของตัวเอง: ไม่มี DOM ไม่มี Node ไม่มี `require` / `import()`; ทุกอย่างนอก module ผ่าน `$` (`$.process.run`, `$.http.fetch`, `$.fs.exists`, `$.ui.status`, `$.ui.toast`, `$.clock`, `$.command.register`)
- userConfig: `officeDir` (default `/Users/jakkaphan.c/code/custom-claude`), `port` (default `8765`), `statusLine` (`on`/`off`, default `on`)
- บรรทัด feed ต้อง parse ได้ค่าเดียวกับที่ `tools/office-hook.py` เขียน (ยกเว้น `ts`) หน้า office ไม่ต้องแก้
- hook ของ feed และ status ห้ามเปลี่ยนผลของ event ห้าม block ห้าม throw ออก: เรียก `next(e)` แล้วคืนผลนั้นเสมอ งานของ mod อยู่ใน `try/catch` เงียบ
- server bind `127.0.0.1` เท่านั้น
- ข้อความที่ผู้ใช้เห็นเป็นภาษาไทย
- การแก้ `~/.claude/settings.json` ต้องแสดง diff และได้คำตอบตกลงจากผู้ใช้ในแชตก่อน
- ไม่มี `tsc` ในเครื่อง: ตรวจด้วย `claude plugin validate mods/office` และ `claude plugin test mods/office` (คอมไพล์ TS อยู่แล้ว)
- commit ทุก task บน branch `feat/office-mod` (ข้อความ commit ลงท้ายด้วย `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`)

### ส่วนที่ต่างจาก spec โดยตั้งใจ
- URL ใช้ `http://127.0.0.1:<port>/…` แทน `localhost` เพราะ server bind แค่ IPv4 และ `localhost` อาจไปที่ `::1` ก่อน
- ไม่มีการ "ติดตาม session": mod หนึ่งตัวรันในแต่ละ session และเห็นเฉพาะ event ของ session ตัวเอง status line จึงเป็นของ session นั้นเสมอ
- การล้าง status หลังว่าง 5 วินาทีใช้ `$.clock.every(1000)` ที่ตั้งใน `session.start` (แบบ `context-bar`) แทนการรอในตัว hook ซึ่งจะ block event
- fixture เทียบรูปแบบเทียบเป็น object ที่ parse แล้ว ไม่ใช่ข้อความ (Python เขียน `", "`/`": "` ส่วน JS ไม่มีช่องว่าง)

## Review Focus

1. `officeDir` ลงท้ายด้วย `/` หรือมีช่องว่าง/อักษรไทยในพาธ — path ใน argv ของ `sh` ต้องถูก quote และไม่ซ้อน `//` → test ใน Task 3
2. event ที่ field เป็นค่าว่าง (`""`, ไม่มี `tool_input`, `tool_input` ไม่ใช่ object, prompt มีแต่ช่องว่าง) — บรรทัดต้องเหมือน Python (ข้ามค่าว่าง, prompt ว่างกลายเป็น `""`) → fixture ใน Task 2
3. ข้อความยาวที่มี emoji หรืออักษรนอก BMP — ต้องตัดตามจำนวน code point แบบ Python ไม่ใช่ UTF-16 → fixture ใน Task 2
4. `/office` ตอนมีโปรแกรมอื่นจับ port อยู่แล้ว (ตอบ แต่ไม่ใช่ office) — ต้องไม่ spawn ซ้ำและยังเปิด URL ให้ → test ใน Task 6
5. `$.process.run` throw (sh หายไป / timeout) ระหว่าง event — Claude ต้องทำงานต่อ ผลของ event ไม่เปลี่ยน → test ใน Task 3

---

## File Structure

| ไฟล์ | หน้าที่ |
|---|---|
| `mods/office/.claude-plugin/plugin.json` (ใหม่) | manifest + userConfig + types |
| `mods/office/hooks/hooks.json` (ใหม่) | `{ "modules": ["./register.ts"] }` |
| `mods/office/hooks/register.ts` (ใหม่) | ต่อ hook ทั้งหมด |
| `mods/office/hooks/config.ts` (ใหม่) | แปลง options เป็น `{officeDir, port, statusLine}` |
| `mods/office/hooks/feed.ts` (ใหม่) | `feedLine(e, ts)`, `appendLine($, dir, line)`, `capFeed` |
| `mods/office/hooks/status.ts` (ใหม่) | `step(crew, e, now)`, `statusText(crew)`, `glyphFor(tool, command)` |
| `mods/office/hooks/server.ts` (ใหม่) | `openOffice($, cfg)`, `stopServer($)` |
| `mods/office/hooks/state.ts` (ใหม่) | atom ของ `$.state` |
| `mods/office/types/index.d.ts` (ใหม่) | สัญญา `PluginState['office']` และ type ของ Crew |
| `mods/office/tests/fixtures/feed-fixtures.ts` (ใหม่, สร้างจาก Python) | event ดิบ → บรรทัดที่คาด |
| `mods/office/tests/*.test.ts` (ใหม่) | feed, status, server, wiring |
| `mods/.claude-plugin/marketplace.json` (แก้) | เพิ่ม `office` |
| `tools/office-hook.py`, `tests/test_office_hook.py` (ลบใน Task 7) | ถูกแทนด้วย mod |

---

### Task 1: Spike — พิสูจน์ event และ server เบื้องหลัง (โค้ดทิ้ง)

**Files:**
- Create (ทิ้งหลังจบ): `<scratchpad>/office-spike/.claude-plugin/plugin.json`, `<scratchpad>/office-spike/hooks/hooks.json`, `<scratchpad>/office-spike/hooks/register.ts`

**Interfaces:**
- Produces: ข้อเท็จจริง 4 ข้อใน ledger (ชื่อ field ของ event, `agent_id` ของ subagent, `$.fs.exists`/`$.http.fetch` นอก cwd ใช้ได้ไหม, server ที่ `nohup … &` อยู่รอดหลัง hook/หลัง session จบ) ที่ Task 3–6 ใช้

- [ ] **Step 1: เขียน spike mod**

`<scratchpad>` คือ scratchpad directory ของ session
`plugin.json`: `{ "name": "office-spike", "version": "0.0.1", "description": "throwaway" }`
`hooks.json`: `{ "modules": ["./register.ts"] }`
`register.ts`:
```ts
import type { Register } from 'claude-code'

const OUT = '<scratchpad>/office-spike/feed.jsonl'
const write = async ($: any, obj: unknown) => {
  await $.process.run(['sh', '-c', 'cat >> "$1"', 'sh', OUT], { stdin: JSON.stringify(obj) + '\n' })
}
const tap = async ($: any, e: any, next: any) => {
  const r = await next(e)
  await write($, { name: e.hook_event_name, agent_id: e.agent_id ?? null, agent_type: e.agent_type ?? null, tool: e.tool_name ?? null, keys: Object.keys(e) })
  return r
}

export const register: Register = on => {
  on('classic.UserPromptSubmit', tap)
  on('classic.PreToolUse', tap)
  on('classic.PostToolUse', tap)
  on('classic.PostToolUseFailure', tap)
  on('classic.SubagentStart', tap)
  on('classic.SubagentStop', tap)
  on('classic.Stop', tap)
  on('session.start', async ($: any, e: any, next: any) => {
    const r = await next(e)
    const s = await $.process.run(['sh', '-c', 'nohup python3 -m http.server 8799 --bind 127.0.0.1 --directory "$1" >/dev/null 2>&1 & echo $!', 'sh', '/Users/jakkaphan.c/code/custom-claude'])
    let up = false
    for (let i = 0; i < 15 && !up; i++) { await $.clock.sleep(200); try { up = (await $.http.fetch('http://127.0.0.1:8799/agent-office-doraemon.html', { method: 'HEAD' })).ok } catch {} }
    const exists = await $.fs.exists('/Users/jakkaphan.c/code/custom-claude/agent-office-doraemon.html')
    await write($, { name: 'session.start', pid: s.stdout.trim(), up, exists })
    return r
  })
}
```

- [ ] **Step 2: validate**

Run: `claude plugin validate <scratchpad>/office-spike`
Expected: `✔ Validation passed` (ถ้าไม่ผ่าน แก้ตามข้อความ แล้วบันทึกเป็น Ruling ว่าต่างจากโค้ดใน plan อย่างไร)

- [ ] **Step 3: รัน session headless ที่โหลด spike**

Run:
```bash
cd /Users/jakkaphan.c/code/custom-claude && claude -p --plugin-dir <scratchpad>/office-spike --allowedTools "Bash Agent" "Run the Bash command 'echo spike-main'. Then use the Agent tool with subagent_type general-purpose and the prompt 'Run the Bash command echo spike-sub and reply done'. Then reply done."
```
Expected: จบด้วยคำว่า done

- [ ] **Step 4: อ่านผล**

Run: `cat <scratchpad>/office-spike/feed.jsonl; kill $(python3 -c "import json;print([json.loads(l) for l in open('<scratchpad>/office-spike/feed.jsonl')][0].get('pid',''))") 2>/dev/null; curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8799/agent-office-doraemon.html`
Expected / สิ่งที่ต้องจด:
- บรรทัด `session.start` มี `pid` เป็นตัวเลข, `up: true`, `exists: true` (ถ้า `up` false หรือ `exists` false จด: `$.http.fetch`/`$.fs.exists` ใช้กับ localhost/นอก cwd ไม่ได้)
- มี `UserPromptSubmit`, `PreToolUse`(Bash, ไม่มี agent_id), `PreToolUse`(Agent), `SubagentStart`, `PreToolUse`(Bash, มี agent_id), `SubagentStop`, `Stop`
- `keys` ของ PreToolUse มี `tool_input` (ไม่ใช่ `input`)
- server: ก่อนสั่ง kill server ยังตอบ (curl ก่อน kill) = อยู่รอดหลัง session จบ

- [ ] **Step 5: บันทึกผลและตัดสินเส้นทาง**

เขียนผลลง ledger:
- ถ้า event `classic.*` ไม่มาเลย: ทำตาม fallback ใน spec (Task 3 เปลี่ยนเป็น "ไม่ทำ feed" และ Task 7 ไม่ลบ hook เดิม) บันทึกเป็น Ruling
- ถ้า `$.http.fetch` ใช้ไม่ได้: Task 6 เช็ก server ด้วย `$.process.run(['curl','-s','-o','/dev/null','-w','%{http_code}',url])` แทน
- ถ้า `$.fs.exists` นอก cwd ใช้ไม่ได้: Task 3/6 ใช้ `$.process.run(['test','-e',path])` (`exitCode === 0`) แทน
- ถ้า server ไม่รอด: Task 6 ใช้ `$.process.spawn` ที่ผูก session ตาม fallback ใน spec

ลบ `<scratchpad>/office-spike` ทั้งโฟลเดอร์ ไม่ commit

---

### Task 2: โครง mod และ `feedLine` ตรงกับ Python

**Files:**
- Create: `mods/office/.claude-plugin/plugin.json`, `mods/office/hooks/hooks.json`, `mods/office/hooks/register.ts`, `mods/office/hooks/feed.ts`, `mods/office/types/index.d.ts`, `mods/office/tests/fixtures/feed-fixtures.ts`, `mods/office/tests/feed.test.ts`

**Interfaces:**
- Produces: `feedLine(e: Record<string, unknown>, ts: number): Record<string, unknown>`; `trim(value: unknown, n: number, keepEnd?: boolean): string`; `FIXTURES: { event: Record<string, unknown>; line: Record<string, unknown> }[]`

- [ ] **Step 1: branch และโครง manifest**

Run: `cd /Users/jakkaphan.c/code/custom-claude && git checkout -b feat/office-mod`
สร้าง `mods/office/.claude-plugin/plugin.json`:
```json
{
  "name": "office",
  "version": "0.1.0",
  "description": "Doraemon Office: feeds Claude Code activity to the office page, /office opens it, and a status line says who is doing what",
  "author": { "name": "jakkaphan.c" },
  "license": "MIT",
  "types": "./types/index.d.ts",
  "userConfig": {
    "officeDir": { "type": "string", "title": "Office folder", "description": "Folder holding agent-office-doraemon.html and live/", "default": "/Users/jakkaphan.c/code/custom-claude" },
    "port": { "type": "string", "title": "Port", "description": "Port of the local office server", "default": "8765" },
    "statusLine": { "type": "string", "title": "Status line", "description": "Show who is doing what in the status line", "default": "on", "options": ["on", "off"] }
  }
}
```
`mods/office/hooks/hooks.json`: `{ "modules": ["./register.ts"] }`
`mods/office/hooks/register.ts` (ชั่วคราว, Task 3 เติม):
```ts
import type { Register } from 'claude-code'

export const register: Register = () => {}
```
`mods/office/types/index.d.ts`:
```ts
export type Job = { use: string; body: string; type: string; agentId: string | null }
export type Crew = {
  jobs: Job[]
  last: { who: string; glyph: string; tool: string } | null
  waiting: boolean
  stopped: boolean
  idleSince: number | null
}

declare module 'claude-code' {
  interface PluginState {
    office: { crew: Crew; shown: string | null; serverPid: number | null; warned: boolean; written: number }
  }
}
```

- [ ] **Step 2: สร้าง fixture จาก Python (ก่อน office-hook.py ถูกลบ)**

Run (สคริปต์ครั้งเดียว ไม่เก็บ):
```bash
cd /Users/jakkaphan.c/code/custom-claude && python3 - <<'EOF'
import json, os, subprocess, sys, tempfile
long = 'x' * 300
events = [
  {'hook_event_name': 'UserPromptSubmit', 'session_id': 's1', 'cwd': '/p', 'prompt': '  แก้บั๊ก login\nบรรทัดสอง  '},
  {'hook_event_name': 'UserPromptSubmit', 'session_id': 's1', 'prompt': '   '},
  {'hook_event_name': 'UserPromptSubmit', 'session_id': 's1', 'prompt': '😀' * 250},
  {'hook_event_name': 'PreToolUse', 'session_id': 's1', 'tool_name': 'Read', 'tool_use_id': 't1', 'tool_input': {'file_path': '/very/long/' + 'd/' * 100 + 'file.ts'}},
  {'hook_event_name': 'PreToolUse', 'session_id': 's1', 'tool_name': 'Bash', 'tool_use_id': 't2', 'tool_input': {'command': 'echo ' + long, 'description': 'พูด ' * 50}},
  {'hook_event_name': 'PreToolUse', 'session_id': 's1', 'tool_name': 'Agent', 'tool_use_id': 't3', 'tool_input': {'subagent_type': 'general-purpose', 'description': 'แก้ไฟล์', 'isolation': 'worktree', 'prompt': 'ignored'}},
  {'hook_event_name': 'PreToolUse', 'session_id': 's1', 'tool_name': 'Grep', 'tool_input': {'pattern': 'a' * 130, 'path': ''}},
  {'hook_event_name': 'PreToolUse', 'session_id': 's1', 'tool_name': 'TodoWrite', 'tool_input': {}},
  {'hook_event_name': 'PreToolUse', 'session_id': 's1', 'tool_name': 'X', 'tool_input': 'not a dict'},
  {'hook_event_name': 'SubagentStart', 'session_id': 's1', 'agent_id': 'ag1', 'agent_type': 'Explore'},
  {'hook_event_name': 'PostToolUseFailure', 'session_id': 's1', 'agent_id': 'ag1', 'agent_type': 'Explore', 'tool_name': 'Bash', 'tool_input': {'command': 'false'}},
  {'hook_event_name': 'Notification', 'session_id': 's1', 'notification_type': 'permission_prompt', 'message': 'Claude needs your permission ' + long},
  {'hook_event_name': 'PreCompact', 'session_id': 's1', 'trigger': 'auto', 'custom_instructions': ''},
  {'hook_event_name': 'Stop', 'session_id': 's1', 'stop_hook_active': False, 'transcript_path': '/t.jsonl'},
]
out = []
for ev in events:
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, 'e.jsonl')
        subprocess.run([sys.executable, 'tools/office-hook.py'], input=json.dumps(ev), text=True, env={**os.environ, 'OFFICE_FEED': f}, check=True)
        line = json.loads(open(f, encoding='utf-8').read()); line.pop('ts')
        out.append({'event': ev, 'line': line})
src = '// Made once from tools/office-hook.py (before it was removed): each hook event and the feed line it wrote, ts left out.\n'
src += 'export const FIXTURES: { event: Record<string, unknown>; line: Record<string, unknown> }[] = ' + json.dumps(out, ensure_ascii=False, indent=2) + '\n'
os.makedirs('mods/office/tests/fixtures', exist_ok=True)
open('mods/office/tests/fixtures/feed-fixtures.ts', 'w', encoding='utf-8').write(src)
print(len(out), 'fixtures')
EOF
```
Expected: `14 fixtures`

- [ ] **Step 3: เขียน test ที่พัง**

`mods/office/tests/feed.test.ts`:
```ts
import { expect, test } from 'claude-code/testing'

import { feedLine } from '../hooks/feed'
import { FIXTURES } from './fixtures/feed-fixtures'

test('every fixture event gives the line office-hook.py wrote', async () => {
  for (const { event, line } of FIXTURES) {
    const got = feedLine(event, 123.5)
    expect(got.ts).toBe(123.5)
    const { ts, ...rest } = got
    expect(rest).toEqual(line)
  }
})

test('the timestamp comes first, like the Python line', async () => {
  expect(Object.keys(feedLine({ hook_event_name: 'Stop', session_id: 's' }, 1))[0]).toBe('ts')
})
```

- [ ] **Step 4: รันให้เห็นว่าพัง**

Run: `claude plugin test mods/office`
Expected: FAIL (`feedLine` ไม่มี / module `../hooks/feed` หาไม่เจอ)

- [ ] **Step 5: เขียน `feed.ts`**

`mods/office/hooks/feed.ts`:
```ts
// One classic hook event → the line the office page reads: the same fields, cut the same way, as
// tools/office-hook.py wrote them (paths keep their file name, everything else keeps its start).
const TOOL_FIELDS: Record<string, number> = {
  file_path: 160, path: 160, notebook_path: 160, pattern: 120, command: 160,
  description: 120, subagent_type: 60, url: 160, query: 120, isolation: 20,
}
const PATH_FIELDS = new Set(['file_path', 'path', 'notebook_path'])
const KEEP = ['hook_event_name', 'session_id', 'agent_id', 'agent_type', 'tool_name', 'tool_use_id', 'cwd', 'notification_type', 'trigger']

// lengths count code points, as Python's len() does, so an emoji is one character
export function trim(value: unknown, n: number, keepEnd = false): string {
  const s = String(value), cs = Array.from(s)
  if (cs.length <= n) return s
  return keepEnd ? '…' + cs.slice(-(n - 1)).join('') : cs.slice(0, n - 1).join('') + '…'
}

export function feedLine(e: Record<string, unknown>, ts: number): Record<string, unknown> {
  const line: Record<string, unknown> = { ts }
  for (const k of KEEP) if (e[k]) line[k] = e[k]
  const input = e.tool_input
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    const picked: Record<string, string> = {}
    for (const [k, n] of Object.entries(TOOL_FIELDS)) {
      const v = (input as Record<string, unknown>)[k]
      if (v) picked[k] = trim(v, n, PATH_FIELDS.has(k))
    }
    if (Object.keys(picked).length) line.input = picked
  }
  if (typeof e.message === 'string' && e.message) line.message = trim(e.message, 160)
  if (typeof e.prompt === 'string' && e.prompt) {
    const p = e.prompt.trim()
    line.prompt = trim(p ? p.split(/\r\n|\r|\n/)[0] : '', 200)
  }
  return line
}
```
(ลำดับ key ต้องเหมือน Python: KEEP → `message` → `input` → `prompt` ถ้า fixture ไม่ตรงเพราะลำดับ ให้ย้าย `message` ไปหลัง `input` ตาม fixture — `toEqual` ไม่สนลำดับ แต่ test ที่สองสน `ts`)

หมายเหตุ: ใน `office-hook.py` `message` ถูกใส่ก่อน `input` (ดูสคริปต์) — ตรงกับโค้ดนี้แล้ว

- [ ] **Step 6: รันให้ผ่าน**

Run: `claude plugin test mods/office` แล้ว `claude plugin validate mods/office`
Expected: 2 tests pass; `✔ Validation passed`
ถ้า fixture บางตัวไม่ตรง: อ่าน diff ในผล test แก้ `feed.ts` ให้ตรง Python (Python คือความจริง) ห้ามแก้ fixture

- [ ] **Step 7: Commit**
```bash
git add mods/office && git commit -m "feat(office-mod): manifest and feed lines identical to office-hook.py"
```

---

### Task 3: เขียน feed จาก event `classic.*`

**Files:**
- Create: `mods/office/hooks/config.ts`, `mods/office/hooks/state.ts`, `mods/office/tests/wiring.test.ts`
- Modify: `mods/office/hooks/feed.ts`, `mods/office/hooks/register.ts`

**Interfaces:**
- Consumes: `feedLine` (Task 2), ผล Task 1 (`exists` ผ่าน `$.fs.exists` หรือ `test -e`)
- Produces: `config(options) → { officeDir: string; port: number; statusLine: boolean }`; atoms `crewAtom`, `shownAtom`, `pidAtom`, `warnedAtom`, `writtenAtom` (key `office.*`); `appendLine($, dir, line): Promise<void>`; `CLASSIC_EVENTS` ที่ register ใช้; hook `tap($, e, next)` ที่ Task 5 ต่อ status เข้ามา

- [ ] **Step 1: เขียน test ที่พัง**

`mods/office/tests/wiring.test.ts`:
```ts
import { expect, test } from 'claude-code/testing'

const runs: { argv: readonly string[]; stdin?: string }[] = []
const lines = () => runs.filter(r => r.argv.join(' ').includes('cat >>')).map(r => JSON.parse(String(r.stdin)))
const answer = (on: any, { exists = true, fail = false } = {}) => {
  runs.length = 0
  on('process.run', ($$: any, e: any) => {
    if (fail) throw new Error('sh is gone')
    runs.push({ argv: e.argv, stdin: e.init?.stdin })
    return { value: { exitCode: 0, stdout: '', stderr: '' } }
  })
  on('fs.exists', () => ({ value: exists }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
}

test('a SubagentStart becomes one feed line in <officeDir>/live/events.jsonl', { options: { officeDir: '/tmp/office dir/' } }, async ($, on) => {
  answer(on)
  await $.classic.SubagentStart({ agent_id: 'ag1', agent_type: 'Explore' })
  const r = runs.find(r => r.argv.join(' ').includes('cat >>'))!
  expect(r.argv[r.argv.length - 1]).toBe('/tmp/office dir/live/events.jsonl')
  expect(lines()[0]).toMatchObject({ hook_event_name: 'SubagentStart', agent_id: 'ag1', agent_type: 'Explore' })
})

test('a missing office folder writes nothing and warns once', { options: { officeDir: '/nope' } }, async ($, on) => {
  answer(on, { exists: false })
  const toasts: string[] = []
  on('ui.toast', ($$: any, e: any) => { toasts.push(e.text); return { value: undefined } })
  await $.classic.SubagentStart({ agent_id: 'a', agent_type: 'x' })
  await $.classic.SubagentStop({ agent_id: 'a', agent_type: 'x' })
  expect(lines().length).toBe(0)
  expect(toasts.filter(t => t.includes('/nope')).length).toBe(1)
})

test('a failing shell never changes or breaks the event', async ($, on) => {
  answer(on, { fail: true })
  await expect($.classic.SubagentStart({ agent_id: 'a', agent_type: 'x' })).resolves.toBeDefined()
})
```

- [ ] **Step 2: รันให้เห็นว่าพัง**

Run: `claude plugin test mods/office`
Expected: FAIL ใน `wiring.test.ts` (ไม่มีบรรทัดถูกเขียน)

- [ ] **Step 3: config, state, appendLine**

`mods/office/hooks/config.ts`:
```ts
import type { PluginOptions } from 'claude-code'

export const DEFAULT_DIR = '/Users/jakkaphan.c/code/custom-claude'
export type Config = { officeDir: string; port: number; statusLine: boolean }

export function config(o: PluginOptions): Config {
  const port = Number(o.port)
  return {
    officeDir: (String(o.officeDir || DEFAULT_DIR).trim().replace(/\/+$/, '')) || '/',
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : 8765,
    statusLine: o.statusLine !== 'off',
  }
}
```
`mods/office/hooks/state.ts`:
```ts
import { atom } from 'claude-code'

import type { Crew } from '../types'

export const EMPTY: Crew = { jobs: [], last: null, waiting: false, stopped: false, idleSince: null }
export const crewAtom = atom({ plugin: 'office', key: 'crew' } as const, EMPTY)
export const shownAtom = atom({ plugin: 'office', key: 'shown' } as const, null)
export const pidAtom = atom({ plugin: 'office', key: 'serverPid' } as const, null)
export const warnedAtom = atom({ plugin: 'office', key: 'warned' } as const, false)
export const writtenAtom = atom({ plugin: 'office', key: 'written' } as const, 0)
```
ต่อท้าย `feed.ts`:
```ts
import type { EngineInterface } from 'claude-code'

import { read, update } from 'claude-code'
import { warnedAtom, writtenAtom } from './state'

const MAX_BYTES = 400_000, KEEP_LINES = 1500, CHECK_EVERY = 200

// append with the shell's O_APPEND, safe while several sessions write the same feed
export async function appendLine($: EngineInterface, dir: string, line: string) {
  if (!(await $.fs.exists(dir))) {
    if (!(await read($, warnedAtom))) { await update($, warnedAtom, () => true); await $.ui.toast(`office: ไม่พบโฟลเดอร์ ${dir}`) }
    return
  }
  const file = `${dir}/live/events.jsonl`
  await $.process.run(['sh', '-c', 'mkdir -p "$(dirname "$1")" && cat >> "$1"', 'sh', file], { stdin: line + '\n', timeoutMs: 2000 })
  const n = await update($, writtenAtom, v => v + 1)
  if (n % CHECK_EVERY === 0) {
    // past the size cap keep only the newest lines, as office-hook.py did
    await $.process.run(['sh', '-c', '[ "$(wc -c < "$1")" -gt "$2" ] && tail -n "$3" "$1" > "$1.tmp" && mv "$1.tmp" "$1"; true',
      'sh', file, String(MAX_BYTES), String(KEEP_LINES)], { timeoutMs: 5000 })
  }
}
```
(ย้าย `import` ขึ้นบนสุดของไฟล์ให้เรียบร้อย; ถ้า Task 1 บอกว่า `$.fs.exists` ใช้นอก cwd ไม่ได้ เปลี่ยนเป็น `(await $.process.run(['test','-d',dir])).exitCode === 0`; ถ้า `update` ไม่คืนค่าใหม่ ให้ `read` ซ้ำหลัง `update`)

- [ ] **Step 4: ต่อ hook ใน `register.ts`**

```ts
import type { EngineInterface, Register } from 'claude-code'

import { config } from './config'
import { appendLine, feedLine } from './feed'

export const register: Register = (on, options) => {
  const cfg = config(options)
  // every classic event: let it run untouched, then write its feed line; the mod never blocks Claude
  const tap = async ($: EngineInterface, e: any, next: (e: any) => Promise<any>) => {
    const result = await next(e)
    try { await appendLine($, cfg.officeDir, JSON.stringify(feedLine(e, Date.now() / 1000))) } catch {}
    return result
  }
  on('classic.UserPromptSubmit', tap)
  on('classic.PreToolUse', tap)
  on('classic.PostToolUse', tap)
  on('classic.PostToolUseFailure', tap)
  on('classic.SubagentStart', tap)
  on('classic.SubagentStop', tap)
  on('classic.Stop', tap)
  on('classic.Notification', tap)
  on('classic.PreCompact', tap)
}
```

- [ ] **Step 5: รันให้ผ่าน**

Run: `claude plugin test mods/office` และ `claude plugin validate mods/office`
Expected: 5 tests pass; validation passed (รายงานว่าเรียก process.run, fs.exists, ui.toast)

- [ ] **Step 6: Commit**
```bash
git add mods/office && git commit -m "feat(office-mod): write the feed from classic hook events"
```

---

### Task 4: สถานะทีมและข้อความ status line (ฟังก์ชันบริสุทธิ์)

**Files:**
- Create: `mods/office/hooks/status.ts`, `mods/office/tests/status.test.ts`

**Interfaces:**
- Consumes: `Crew`, `Job` (types), `EMPTY` (state.ts)
- Produces: `step(c: Crew, e: Record<string, unknown>, now: number): Crew`; `statusText(c: Crew): string | undefined`; `glyphFor(tool: string, command?: string): string`; `IDLE_MS = 5000`

- [ ] **Step 1: เขียน test ที่พัง**

`mods/office/tests/status.test.ts`:
```ts
import { expect, test } from 'claude-code/testing'

import { EMPTY } from '../hooks/state'
import { statusText, step } from '../hooks/status'

const run = (events: Record<string, unknown>[]) => events.reduce((c, e, i) => step(c, e, i * 1000), EMPTY)
const dispatch = (use: string, type = 'general-purpose') => ({ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_use_id: use, tool_input: { subagent_type: type, description: 'งาน' } })
const start = (id: string, type = 'general-purpose') => ({ hook_event_name: 'SubagentStart', agent_id: id, agent_type: type })

test('three generals: the third works as general③', async () => {
  const c = run([{ hook_event_name: 'UserPromptSubmit', prompt: 'แก้' }, dispatch('u1'), start('a1'), dispatch('u2'), start('a2'), dispatch('u3'), start('a3'),
    { hook_event_name: 'PreToolUse', agent_id: 'a3', agent_type: 'general-purpose', tool_name: 'Edit', tool_input: { file_path: '/p/x.ts' } }])
  expect(statusText(c)).toBe('🏢 general③ ✎ Edit · 3 คนทำงาน')
})

test('explorers get their own name and the search glyph', async () => {
  const c = run([dispatch('u1', 'Explore'), start('a1', 'Explore'), { hook_event_name: 'PreToolUse', agent_id: 'a1', agent_type: 'Explore', tool_name: 'Grep', tool_input: { pattern: 'x' } }])
  expect(statusText(c)).toBe('🏢 Explore ⌕ Grep · 1 คนทำงาน')
})

test('main alone: no head count, test commands get the test glyph', async () => {
  const c = run([{ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'npm test' } }])
  expect(statusText(c)).toBe('🏢 main ▶ Bash')
})

test('a permission prompt shows the bell until the next event', async () => {
  let c = run([{ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'rm -rf build' } },
    { hook_event_name: 'Notification', notification_type: 'permission_prompt', message: 'Claude needs your permission to use Bash' }])
  expect(statusText(c)).toBe('🔔 รออนุมัติ · main ◆ Bash')
  c = step(c, { hook_event_name: 'PostToolUse', tool_name: 'Bash' }, 9000)
  expect(statusText(c)!.startsWith('🏢')).toBe(true)
  c = step(c, { hook_event_name: 'Notification', notification_type: 'idle_prompt', message: 'waiting' }, 9500)
  expect(statusText(c)!.startsWith('🏢')).toBe(true)
})

test('stop with nobody left marks the crew idle; a subagent still working keeps it busy', async () => {
  let c = run([dispatch('u1'), start('a1'), { hook_event_name: 'Stop' }])
  expect(c.idleSince).toBe(null)
  c = step(c, { hook_event_name: 'SubagentStop', agent_id: 'a1', agent_type: 'general-purpose' }, 7000)
  expect(c.idleSince).toBe(7000)
  c = step(c, { hook_event_name: 'UserPromptSubmit', prompt: 'ต่อ' }, 8000)
  expect(c.idleSince).toBe(null); expect(c.jobs.length).toBe(0)
})

test('an agent message is not a new prompt', async () => {
  const c = run([dispatch('u1'), start('a1'), { hook_event_name: 'UserPromptSubmit', prompt: '<agent-message from="x">done</agent-message>' }])
  expect(c.jobs.length).toBe(1)
})

test('the text is cut to 60 characters', async () => {
  const c = run([{ hook_event_name: 'PreToolUse', tool_name: 'mcp__server__' + 'a'.repeat(80) }])
  expect(Array.from(statusText(c)!).length).toBe(60)
})
```

- [ ] **Step 2: รันให้เห็นว่าพัง**

Run: `claude plugin test mods/office`
Expected: FAIL (`../hooks/status` ไม่มี)

- [ ] **Step 3: เขียน `status.ts`**

```ts
// A small copy of the office's own bookkeeping, enough to say who is doing what in one status line.
import type { Crew, Job } from '../types'

import { EMPTY } from './state'

export const IDLE_MS = 5000
const MAX_LEN = 60
const CIRCLED = ['', '②', '③']
const AGENT_MSG = /^\s*<(agent-message|task-notification|system-reminder|local-command|command-)/

const baseOf = (type: unknown) => {
  const t = String(type || '').toLowerCase()
  return /explore|search|research/.test(t) ? 'Explore' : /plan|architect/.test(t) ? 'Plan'
    : /test|qa/.test(t) ? 'tester' : /review|security|audit/.test(t) ? 'reviewer' : 'general'
}
// the first free body of that character: itself, then ②, then ③ (which takes any overflow)
const bodyFor = (jobs: Job[], base: string) => {
  const taken = new Set(jobs.map(j => j.body))
  return [0, 1, 2].map(i => base + CIRCLED[i]).find(b => !taken.has(b)) ?? base + '③'
}
const toolLabel = (n: string) => n.replace(/^mcp__[^_]+(?:_[^_]+)*?__/, '')

// the room a tool belongs in, as the office page decides it (deptForTool), shown as its glyph
export function glyphFor(tool: string, command = ''): string {
  if (/^(Read|Grep|Glob|LS|WebFetch|WebSearch|NotebookRead)$/.test(tool) || /^mcp__.*(search|read|fetch|get|list|query)/i.test(tool)) return '⌕'
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) return '✎'
  if (/^(TodoWrite|TaskCreate|TaskUpdate|ExitPlanMode|EnterPlanMode)$/.test(tool)) return '▦'
  if (tool === 'Bash' && /\b(test|jest|vitest|pytest|mocha|e2e|playwright|cypress|tsc|lint|eslint|check)\b/i.test(command)) return '▶'
  if (tool === 'Bash' && /\bgit (diff|log|show|blame)\b/.test(command)) return '✓'
  return '◆'
}

export function step(c: Crew, e: Record<string, unknown>, now: number): Crew {
  const name = String(e.hook_event_name || ''), agentId = e.agent_id ? String(e.agent_id) : null
  const input = (e.tool_input && typeof e.tool_input === 'object' ? e.tool_input : {}) as Record<string, unknown>
  let n: Crew = { ...c, jobs: c.jobs }
  if (name !== 'Notification') n.waiting = false
  if (name === 'UserPromptSubmit') {
    if (AGENT_MSG.test(String(e.prompt || ''))) return n
    return { ...EMPTY }
  }
  if (name === 'Notification') {
    const perm = e.notification_type ? e.notification_type === 'permission_prompt' : /permission/i.test(String(e.message || ''))
    return perm ? { ...n, waiting: true } : n
  }
  if (name === 'PreToolUse' && e.tool_name === 'Agent' && !agentId) {
    const type = String(input.subagent_type || 'general-purpose'), body = bodyFor(n.jobs, baseOf(type))
    n = { ...n, jobs: [...n.jobs, { use: String(e.tool_use_id || body + now), body, type, agentId: null }], last: { who: 'main', glyph: '◆', tool: `สั่ง ${body}` } }
  } else if (name === 'SubagentStart' && agentId) {
    const i = n.jobs.findIndex(j => !j.agentId && j.type === e.agent_type)
    const k = i < 0 ? n.jobs.findIndex(j => !j.agentId) : i
    if (k >= 0) n = { ...n, jobs: n.jobs.map((j, x) => x === k ? { ...j, agentId } : j) }
  } else if (name === 'PreToolUse' || name === 'PostToolUseFailure') {
    const who = agentId ? (n.jobs.find(j => j.agentId === agentId)?.body ?? baseOf(e.agent_type)) : 'main'
    const tool = String(e.tool_name || '')
    n = { ...n, last: { who, glyph: name === 'PostToolUseFailure' ? '✕' : glyphFor(tool, String(input.command || '')), tool: toolLabel(tool) } }
  } else if (name === 'SubagentStop' && agentId) {
    n = { ...n, jobs: n.jobs.filter(j => j.agentId !== agentId) }
  } else if (name === 'Stop' && !agentId) {
    n = { ...n, stopped: true }
  }
  n.idleSince = n.stopped && !n.jobs.length ? (c.idleSince ?? now) : null
  return n
}

export function statusText(c: Crew): string | undefined {
  if (!c.last && !c.jobs.length && !c.waiting) return undefined
  const core = c.last ? `${c.last.who} ${c.last.glyph} ${c.last.tool}` : 'main'
  const text = (c.waiting ? '🔔 รออนุมัติ · ' : '🏢 ') + core + (c.jobs.length ? ` · ${c.jobs.length} คนทำงาน` : '')
  const cs = Array.from(text)
  return cs.length > MAX_LEN ? cs.slice(0, MAX_LEN - 1).join('') + '…' : text
}
```

- [ ] **Step 4: รันให้ผ่าน**

Run: `claude plugin test mods/office`
Expected: ทุก test ผ่าน (feed 2, wiring 3, status 7)

- [ ] **Step 5: Commit**
```bash
git add mods/office && git commit -m "feat(office-mod): crew bookkeeping and the status line text"
```

---

### Task 5: ต่อ status line เข้ากับ event

**Files:**
- Modify: `mods/office/hooks/register.ts`
- Modify: `mods/office/tests/wiring.test.ts`

**Interfaces:**
- Consumes: `step`, `statusText`, `IDLE_MS` (Task 4), atoms (Task 3), `tap` (Task 3)
- Produces: `showStatus($, cfg)`; `session.start` hook ที่ตั้ง `$.clock.every(1000)`

- [ ] **Step 1: เขียน test ที่พัง**

ต่อท้าย `wiring.test.ts`:
```ts
const statuses = (on: any) => { const seen: (string | undefined)[] = []; on('ui.status', ($$: any, e: any) => { seen.push(e.text); return { value: undefined } }); return seen }

test('the status line follows the crew', async ($, on) => {
  answer(on); const seen = statuses(on)
  await $.classic.UserPromptSubmit({ prompt: 'งาน' })
  await $.classic.SubagentStart({ agent_id: 'a1', agent_type: 'Explore' })
  await $.classic.Notification({ notification_type: 'permission_prompt', message: 'Claude needs your permission to use Bash' })
  expect(seen[seen.length - 1]!.startsWith('🔔 รออนุมัติ')).toBe(true)
})

test('statusLine off never touches the status line', { options: { statusLine: 'off' } }, async ($, on) => {
  answer(on); const seen = statuses(on)
  await $.classic.Notification({ notification_type: 'permission_prompt', message: 'perm' })
  expect(seen.length).toBe(0)
})

test('the line clears 5 s after the work stops', async ($, on) => {
  answer(on); const seen = statuses(on)
  on('session.start', ($$: any, e: any) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'office' } }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.classic.Notification({ notification_type: 'permission_prompt', message: 'perm' })
  await $.classic.Stop({ stop_hook_active: false })
  await mock.clock.advance(6000)
  expect(seen[seen.length - 1]).toBe(undefined)
})
```
(เพิ่ม `mock` ใน import: `import { expect, mock, test } from 'claude-code/testing'`; ถ้า kit เลื่อนนาฬิกาด้วยชื่ออื่น ดูใน `claude-code/testing` types (`grep -n "advance" <types>`) แล้วใช้ตามนั้น บันทึก Ruling)

- [ ] **Step 2: รันให้เห็นว่าพัง**

Run: `claude plugin test mods/office`
Expected: 3 test ใหม่ FAIL

- [ ] **Step 3: ต่อ status ใน `register.ts`**

เพิ่ม import `read, update` จาก `'claude-code'`, `crewAtom, shownAtom` จาก `./state`, `IDLE_MS, statusText, step` จาก `./status`; ภายใน `register` ก่อน `tap`:
```ts
  // show the line only when its text changes; undefined clears it
  const show = async ($: EngineInterface, text: string | undefined) => {
    if (!cfg.statusLine || (await read($, shownAtom)) === (text ?? null)) return
    await update($, shownAtom, () => text ?? null)
    await $.ui.status(text)
  }
```
ใน `tap` หลังเขียน feed:
```ts
    try {
      const crew = await update($, crewAtom, c => step(c, e, Date.now()))
      await show($, statusText(crew))
    } catch {}
```
และเพิ่ม:
```ts
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    $.clock.every(1000, async () => {
      const crew = await read($, crewAtom)
      if (crew.idleSince !== null && (await $.clock.now()) - crew.idleSince >= IDLE_MS) await show($, undefined)
    })
    return result
  })
```
`step` ใช้ `Date.now()` แต่ test เลื่อนนาฬิกาจำลอง: เปลี่ยนเป็น `await $.clock.now()` ทั้งใน `tap` (ส่งเข้า `step`) และใน `every` เพื่อให้ทั้งสองใช้นาฬิกาเดียวกัน

- [ ] **Step 4: รันให้ผ่าน**

Run: `claude plugin test mods/office` และ `claude plugin validate mods/office`
Expected: ทุก test ผ่าน (15); validation passed (state reads: office.crew, office.shown)

- [ ] **Step 5: Commit**
```bash
git add mods/office && git commit -m "feat(office-mod): status line of who is doing what, cleared when the work stops"
```

---

### Task 6: `/office` เปิด server และเบราว์เซอร์

**Files:**
- Create: `mods/office/hooks/server.ts`, `mods/office/tests/server.test.ts`
- Modify: `mods/office/hooks/register.ts`

**Interfaces:**
- Consumes: `config` (Task 3), `pidAtom` (Task 3), ผล Task 1 (fetch/exists ใช้ได้ไหม)
- Produces: `officeUrl(cfg): string`; `openOffice($, cfg): Promise<string>`; `stopServer($): Promise<void>`

- [ ] **Step 1: เขียน test ที่พัง**

`mods/office/tests/server.test.ts`:
```ts
import { expect, test } from 'claude-code/testing'

const setup = (on: any, { up = false, upAfterSpawn = true, page = true } = {}) => {
  const runs: string[][] = []; let spawned = false
  on('process.run', ($$: any, e: any) => {
    runs.push([...e.argv])
    if (e.argv.join(' ').includes('http.server')) { spawned = true; return { value: { exitCode: 0, stdout: '4242\n', stderr: '' } } }
    return { value: { exitCode: 0, stdout: '', stderr: '' } }
  })
  on('http.fetch', () => ({ value: { status: (up || (spawned && upAfterSpawn)) ? 200 : 0, ok: up || (spawned && upAfterSpawn), headers: {}, text: '' } }))
  on('fs.exists', () => ({ value: page }))
  on('clock.sleep', () => ({ value: undefined }))
  on('session.start', ($$: any, e: any) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'office' } }))
  return runs
}
const office = async ($: any) => { await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true }); return $.command.run({ command: 'office', args: '' }) }
const spawns = (runs: string[][]) => runs.filter(r => r.join(' ').includes('http.server')).length
const opens = (runs: string[][]) => runs.filter(r => r.join(' ').includes('open "$1"')).length

test('a running server is reused and the page opens', async ($, on) => {
  const runs = setup(on, { up: true })
  const r = await office($)
  expect(spawns(runs)).toBe(0); expect(opens(runs)).toBe(1)
  expect(r.text).toContain('http://127.0.0.1:8765/agent-office-doraemon.html')
})

test('no server: start one, remember its pid, open the page', async ($, on) => {
  const runs = setup(on)
  const r = await office($)
  expect(spawns(runs)).toBe(1); expect(opens(runs)).toBe(1)
  expect(r.text).toContain('เปิด server ที่ port 8765')
  await $.session.end({ reason: 'other' })
  expect(runs.some(r => r[0] === 'kill' && r[1] === '4242')).toBe(true)
})

test('no office page: say where to set officeDir and start nothing', { options: { officeDir: '/nope' } }, async ($, on) => {
  const runs = setup(on, { page: false })
  const r = await office($)
  expect(spawns(runs)).toBe(0); expect(r.text).toContain('/nope')
})

test('a server that never comes up: say how to start it by hand', async ($, on) => {
  const runs = setup(on, { upAfterSpawn: false })
  const r = await office($)
  expect(opens(runs)).toBe(0); expect(r.text).toContain('python3 -m http.server 8765')
})

test('a server the person started is never killed', async ($, on) => {
  const runs = setup(on, { up: true })
  await office($); await $.session.end({ reason: 'other' })
  expect(runs.some(r => r[0] === 'kill')).toBe(false)
})
```
(ชื่อ event จำลองของ `$.clock.sleep`, รูปของ `$.command.run`/`$.session.end` ให้ตรวจจาก types ตอนรันครั้งแรก ถ้าต่าง แก้ test ให้ตรง API แล้วบันทึก Ruling — พฤติกรรมที่ test ต้องคงไว้)

- [ ] **Step 2: รันให้เห็นว่าพัง**

Run: `claude plugin test mods/office`
Expected: 5 test ใหม่ FAIL (ไม่มีคำสั่ง office)

- [ ] **Step 3: เขียน `server.ts`**

```ts
import type { EngineInterface } from 'claude-code'

import { read, update } from 'claude-code'
import type { Config } from './config'
import { pidAtom } from './state'

export const officeUrl = (cfg: Config) => `http://127.0.0.1:${cfg.port}/agent-office-doraemon.html`

const isUp = async ($: EngineInterface, url: string) => {
  try { return (await $.http.fetch(url, { method: 'HEAD' })).ok } catch { return false }
}

// /office: reuse a server already answering on the port (anyone's), else start one in the background,
// then open the page in the default browser and give the link for Claude's own browser pane
export async function openOffice($: EngineInterface, cfg: Config): Promise<string> {
  const url = officeUrl(cfg)
  let started = false
  if (!(await isUp($, url))) {
    if (!(await $.fs.exists(`${cfg.officeDir}/agent-office-doraemon.html`))) return `ไม่พบหน้า office ที่ ${cfg.officeDir} ตั้งค่า officeDir ใน /config`
    const r = await $.process.run(['sh', '-c', 'nohup python3 -m http.server "$1" --bind 127.0.0.1 --directory "$2" >/dev/null 2>&1 & echo $!',
      'sh', String(cfg.port), cfg.officeDir], { timeoutMs: 5000 })
    const pid = Number(r.stdout.trim())
    if (pid > 0) await update($, pidAtom, () => pid)
    let up = false
    for (let i = 0; i < 15 && !up; i++) { await $.clock.sleep(200); up = await isUp($, url) }
    if (!up) return `เปิด server ไม่สำเร็จ ลองรันเอง: python3 -m http.server ${cfg.port} --bind 127.0.0.1 --directory "${cfg.officeDir}"`
    started = true
  }
  try { await $.process.run(['sh', '-c', 'open "$1" 2>/dev/null || xdg-open "$1"', 'sh', url], { timeoutMs: 5000 }) } catch {}
  return `เปิด office แล้ว: ${url}${started ? ` (เปิด server ที่ port ${cfg.port})` : ''}`
}

// stop only the server this mod started; one the person started has no pid here
export async function stopServer($: EngineInterface) {
  const pid = await read($, pidAtom)
  if (pid === null) return
  await update($, pidAtom, () => null)
  try { await $.process.run(['kill', String(pid)], { timeoutMs: 2000 }) } catch {}
}
```
(ใช้ทางเลือกจาก Task 1 ถ้า fetch/exists ใช้ไม่ได้)

- [ ] **Step 4: ต่อใน `register.ts`**

ใน `session.start` (ก่อน `$.clock.every`): `await $.command.register({ name: 'office', description: 'เปิด Doraemon Office ในเบราว์เซอร์' })`
เพิ่ม:
```ts
  on('command.run', { command: 'office' }, async $ => ({ text: await openOffice($, cfg) }))
  on('session.end', async ($, e, next) => { const result = await next(e); await stopServer($); return result })
```

- [ ] **Step 5: รันให้ผ่าน**

Run: `claude plugin test mods/office` และ `claude plugin validate mods/office`
Expected: ทุก test ผ่าน (20); validation passed (registers command office)

- [ ] **Step 6: Commit**
```bash
git add mods/office && git commit -m "feat(office-mod): /office starts the server if needed and opens the page"
```

---

### Task 7: ลง marketplace, ติดตั้ง, ตรวจจริง และเลิกใช้ hook เดิม

**Files:**
- Modify: `mods/.claude-plugin/marketplace.json`
- Delete: `tools/office-hook.py`, `tests/test_office_hook.py`
- Modify (หลังขออนุญาต): `~/.claude/settings.json`
- Modify: เอกสารที่อ้าง `office-hook.py` (หาโดย grep)

**Interfaces:**
- Consumes: mod ครบจาก Task 2–6

- [ ] **Step 1: marketplace**

ใน `mods/.claude-plugin/marketplace.json` เพิ่มใน `plugins`:
```json
{ "name": "office", "source": "./office", "description": "Doraemon Office feed, /office and a who-is-doing-what status line", "version": "0.1.0" }
```
Run: `claude plugin validate mods/office && claude plugin test mods/office`
Expected: ผ่านทั้งคู่

- [ ] **Step 2: ติดตั้ง**

Run: `claude plugin marketplace update custom-claude-mods && claude plugin install office@custom-claude-mods`
Expected: ติดตั้งสำเร็จ (scope user)

- [ ] **Step 3: ตรวจ feed จริงด้วย session headless (ตอนนี้ hook เดิมยังอยู่ จึงต้องเห็นซ้ำ 2 เท่า)**

Run:
```bash
cd /Users/jakkaphan.c/code/custom-claude && N=$(wc -l < live/events.jsonl) && claude -p --allowedTools "Bash" "Run the Bash command 'echo office-mod-check' and reply done." && tail -n +$((N+1)) live/events.jsonl | python3 -c "
import sys,json,collections
c=collections.Counter(json.loads(l)['hook_event_name'] for l in sys.stdin if l.strip()); print(dict(c))"
```
Expected: ทุกชื่อ event นับได้เป็นเลขคู่ (เช่น `UserPromptSubmit: 2, PreToolUse: 2, PostToolUse: 2, Stop: 2`) = ทั้ง hook เดิมและ mod เขียน

- [ ] **Step 4: ขออนุญาตลบ hook เดิมจาก settings.json**

อ่าน `~/.claude/settings.json` แสดง diff การลบ entry ที่ `command` เรียก `office-hook.py` ออกจาก `hooks` ทั้ง 9 event (event ที่ว่างแล้วลบ key ทิ้ง) ถามผู้ใช้ด้วย AskUserQuestion และ **หยุดรอคำตอบ**
ได้รับอนุญาต: สำรองไฟล์ไว้ใน scratchpad แล้วแก้ด้วย Edit, ตรวจ JSON: `python3 -c "import json,os; json.load(open(os.path.expanduser('~/.claude/settings.json'))); print('ok')"`
ไม่อนุญาต: ข้าม Step 4–5 บันทึกว่า feed จะซ้ำจนกว่าจะลบ

- [ ] **Step 5: ตรวจว่าไม่ซ้ำแล้ว**

รันคำสั่งใน Step 3 อีกครั้ง
Expected: ทุก event นับได้ 1

- [ ] **Step 6: ตรวจ `/office` และ status line**

Run: `curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8765/agent-office-doraemon.html` จดว่ามี server อยู่ไหม แล้ว `claude -p "/office"`
Expected: ข้อความ `เปิด office แล้ว: http://127.0.0.1:8765/agent-office-doraemon.html` และเบราว์เซอร์เปิดหน้า office (ถ้า `-p` ไม่รัน slash command ของ mod ให้บันทึก และให้ผู้ใช้ลองพิมพ์ `/office` ใน session ใหม่เป็นการตรวจสุดท้าย)
status line ตรวจไม่ได้ใน `-p` (ไม่มีจอ) ให้ผู้ใช้ดูใน session ใหม่

- [ ] **Step 7: ลบ hook เดิมออกจาก repo**

ทำเฉพาะเมื่อ Step 4 ได้รับอนุญาต
Run: `git rm tools/office-hook.py tests/test_office_hook.py && grep -rn "office-hook" --include=*.md --include=*.html --include=*.py --include=*.json . | grep -v docs/superpowers`
แก้ทุกที่ที่ยังอ้าง ให้ชี้ไปที่ mod (`claude plugin install office@custom-claude-mods` และ `/office`)

- [ ] **Step 8: Commit**
```bash
git add -A mods tools tests models PRODUCT.md 2>/dev/null; git commit -m "feat(office-mod): list in custom-claude-mods; the mod replaces office-hook.py"
```
