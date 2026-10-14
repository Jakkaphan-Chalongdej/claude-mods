# Office mod

วันที่: 2026-10-14
ที่อยู่: `mods/office/` (marketplace `custom-claude-mods` เดียวกับ `context-bar`)

## เป้าหมาย

ทำให้ Doraemon Office ใช้งานได้ด้วยการติดตั้ง mod ตัวเดียว แทนการตั้ง hook ใน `~/.claude/settings.json` เอง เปิด server เอง และเปิดหน้าเว็บเอง พร้อมสรุปสั้น ๆ ใน Claude ว่าตอนนี้ใครทำอะไร

## สิ่งที่ผู้ใช้ตัดสินใจแล้ว

- ใช้เองก่อน แจกทีหลัง: mod ชี้ไปที่โฟลเดอร์ office ในเครื่อง (ใช้โมเดลโดราเอมอนได้) ออกแบบให้วันหลังเปลี่ยนไปใช้ชุดที่แจกได้โดยแก้แค่ค่า `officeDir`
- สรุปใน Claude แสดงเป็น status line (ไม่ใช้แถบเหนือช่องพิมพ์ เพราะ `context-bar` ใช้อยู่)
- `/office` เปิดเบราว์เซอร์ให้เลย และโชว์ลิงก์ไว้ด้วย
- หน้า office 3D ยังเปิดในเบราว์เซอร์ (pane ของ mod วาด WebGL ไม่ได้)

## นอกขอบเขต

- office แบบ 2D ใน pane ของ Claude
- รวมหน้าเว็บและโมเดลเข้าไปใน mod (ทำตอนจะแจก)
- เปิด server อัตโนมัติตอนเริ่ม session
- รองรับระบบอื่นนอกจาก macOS เกินกว่า fallback `xdg-open`

---

## โครงสร้าง

```
mods/office/
  .claude-plugin/plugin.json     name "office", version 0.1.0, userConfig, types
  hooks/hooks.json               { "modules": ["./register.ts"] }
  hooks/register.ts              ลงทะเบียน hook ทั้งหมด (บาง: เรียก 3 ส่วนด้านล่าง)
  hooks/feed.ts                  แปลง event เป็นบรรทัด feed และเขียนลงไฟล์
  hooks/server.ts                เช็ก/เปิด/ปิด server และเปิดเบราว์เซอร์
  hooks/status.ts                สถานะย่อของทีม และข้อความ status line
  types/index.d.ts               สัญญา $.state ของ mod
  tests/*.test.ts                ทดสอบด้วย claude plugin test
```

`mods/.claude-plugin/marketplace.json` เพิ่มรายการ `office`

### userConfig

| field | ชนิด | ค่าเริ่มต้น | ความหมาย |
|---|---|---|---|
| `officeDir` | string | `/Users/jakkaphan.c/code/custom-claude` | โฟลเดอร์ที่มี `agent-office-doraemon.html` และ `live/` |
| `port` | string | `8765` | port ของ server (เก็บเป็น string แล้ว parse; ไม่ใช่ตัวเลข 1–65535 ให้ใช้ 8765) |
| `statusLine` | string, options `on`/`off` | `on` | เปิดปิดสรุปใน status line |

---

## 1. Feed (`feed.ts`)

แทน `tools/office-hook.py` และ hook 9 ตัวใน `~/.claude/settings.json`

### event ที่ฟัง
`classic.UserPromptSubmit`, `classic.PreToolUse`, `classic.PostToolUse`, `classic.PostToolUseFailure`, `classic.SubagentStart`, `classic.SubagentStop`, `classic.Stop`, `classic.Notification`, `classic.PreCompact`

ทุก hook: เรียก `next(e)` ก่อนเสมอ แล้วค่อยเขียน feed จากค่า `e` (ไม่เปลี่ยนผลของ event, ไม่ block, ไม่ปฏิเสธ) ความผิดพลาดใด ๆ ระหว่างเขียนถูกกลืน (`catch` เงียบ)

### รูปแบบบรรทัด (ต้องเหมือน `office-hook.py` ทุกประการ)
- `ts`: เวลาเป็นวินาที (float, `Date.now()/1000`)
- คัดลอกถ้ามีค่า: `hook_event_name`, `session_id`, `agent_id`, `agent_type`, `tool_name`, `tool_use_id`, `cwd`, `notification_type`, `trigger`
- `message`: ตัดที่ 160 ตัวอักษร (ตัดท้ายแล้วเติม `…`)
- `input`: จาก `tool_input` เฉพาะ field ใน `TOOL_FIELDS` พร้อมความยาวสูงสุด: `file_path` 160, `path` 160, `notebook_path` 160, `pattern` 120, `command` 160, `description` 120, `subagent_type` 60, `url` 160, `query` 120, `isolation` 20; field ที่เป็น path ตัดโดยเก็บท้าย (`…` นำหน้า), อื่น ๆ ตัดท้าย (`…` ต่อท้าย); ใส่ `input` เฉพาะเมื่อมีอย่างน้อยหนึ่ง field
- `prompt`: บรรทัดแรกของ prompt ที่ trim แล้ว ตัดที่ 200
- JSON หนึ่งบรรทัด ไม่ escape อักษรไทย (`JSON.stringify` ปกติ)

### การเขียน
- ไฟล์: `<officeDir>/live/events.jsonl`
- ต่อท้ายด้วย `$.process.run(['sh','-c','mkdir -p "$(dirname "$1")" && cat >> "$1"','sh',path], {stdin: line+'\n', timeoutMs: 2000})` (append แบบ O_APPEND ปลอดภัยเมื่อหลาย session เขียนพร้อมกัน)
- คุมขนาด: ทุก 200 บรรทัดที่ mod เขียน ให้ตรวจขนาด ถ้าเกิน 400,000 ไบต์ ตัดเหลือ 1,500 บรรทัดล่าสุดด้วย `tail -n 1500 f > f.tmp && mv f.tmp f`
- `officeDir` ไม่มีอยู่จริง: ไม่เขียน และเตือนครั้งเดียวต่อ session ด้วย `$.ui.toast('office: ไม่พบโฟลเดอร์ <officeDir>')`

## 2. `/office` (`server.ts`)

ลงทะเบียน `$.command.register({ name: 'office', description: 'เปิด Doraemon Office ในเบราว์เซอร์' })` ใน `session.start` ตอบด้วย `command.run` hook

ลำดับ:
1. URL = `http://localhost:<port>/agent-office-doraemon.html`
2. เช็ก server: `$.http.fetch(URL, {method: 'HEAD', timeoutMs: 1000})` ได้ status 200 ถือว่ามีแล้ว
3. ถ้าไม่มี: ไม่พบ `<officeDir>/agent-office-doraemon.html` ตอบ `{ text: 'ไม่พบหน้า office ที่ <officeDir> ตั้งค่า officeDir ใน /config' }` และจบ; พบ: เปิดด้วย `$.process.run(['sh','-c','nohup python3 -m http.server "$1" --bind 127.0.0.1 --directory "$2" >/dev/null 2>&1 & echo $!','sh',port,officeDir])` เก็บ PID ใน `$.state` (`office.serverPid`) แล้วรอให้ตอบ (เช็กซ้ำทุก 200 ms สูงสุด 3 วินาที); ไม่ขึ้น ตอบข้อความบอกว่าเปิด server ไม่สำเร็จ พร้อมคำสั่งให้รันเอง
4. เปิดเบราว์เซอร์: `open URL` (ถ้าไม่มี `open` ใช้ `xdg-open`) ความล้มเหลวไม่ถือเป็น error
5. ตอบ `{ text: 'เปิด office แล้ว: <URL>' }` (เปิด server ใหม่เติม ` (เปิด server ที่ port <port>)`)

ปิด: `session.end` ฆ่า PID ใน `office.serverPid` ถ้ามี (`kill <pid>`) server ที่ผู้ใช้เปิดเองไม่มี PID ในนั้น จึงไม่ถูกแตะ

## 3. Status line (`status.ts`)

สถานะย่อใน `$.state` (`office.crew`): ต่อ session ที่ติดตามล่าสุด
- `active`: แผนที่ `tool_use_id` ของ Agent → ชื่อร่าง (`general`, `general②` ฯลฯ) ใช้กติกาเดียวกับหน้า office: ชนิดตาม regex `explore|search|research` → Explore, `plan|architect` → Plan, `test|qa` → tester, `review|security|audit` → reviewer, อื่น ๆ → general; ร่างแรกของชนิดใช้ชื่อตัวจริง ร่างถัดไป ②, ③ สูงสุด 3 ร่าง เกินนั้นนับรวมในร่าง ③
- `byAgent`: `agent_id` → ชื่อร่าง (ผูกตอน `SubagentStart` ตามลำดับ pending ของชนิดเดียวกัน)
- `last`: การกระทำล่าสุด `{who, glyph, tool}`
- `waiting`: true ตั้งแต่ `Notification` ที่เป็น permission (`notification_type === 'permission_prompt'` หรือไม่มี type แต่ `message` มีคำว่า permission) จนถึง event ถัดไปใด ๆ ของ session
- รีเซ็ตเมื่อ `UserPromptSubmit` ที่ไม่ใช่ agent-message (regex เดียวกับหน้า office)

ข้อความ (สูงสุด ~60 ตัวอักษร):
- กำลังทำงาน: `🏢 <who> <glyph> <tool> · <n> คนทำงาน` (ส่วน `· n คน…` ใส่เมื่อ n ≥ 1 subagent)
- รออนุมัติ: ขึ้นต้น `🔔 รออนุมัติ · ` แทน `🏢 `
- glyph ตามห้อง: อ่าน/ค้น `⌕`, แก้ไฟล์ `✎`, วางแผน `▦`, เทสต์ `▶`, ตรวจ `✓`, อื่น ๆ `◆` (ใช้ `deptForTool` ฉบับย่อ: ชื่อ tool และ regex คำสั่ง Bash เดียวกับหน้า office)
- ว่าง: หลัง `Stop` ของ main และไม่มี subagent ค้าง 5 วินาที ล้าง status (`$.ui.status(undefined)`); มี event ใหม่ก่อนครบ ยกเลิกการล้าง
- `statusLine: off`: ไม่เรียก `$.ui.status` เลย

## 4. เลิกใช้ของเดิม

ระหว่างติดตั้ง mod จนถึงข้อ 1 ด้านล่าง ทั้ง hook เดิมและ mod เขียน feed พร้อมกัน event จึงซ้ำสองบรรทัด (หน้า office เห็น tool call ซ้ำ แต่ไม่พัง) ให้ทำข้อ 1 ทันทีที่ยืนยันได้

หลังติดตั้ง mod และยืนยันว่า feed เข้าจริงใน session ใหม่:
1. แสดง diff การลบ hook 9 ตัวที่เรียก `office-hook.py` ออกจาก `~/.claude/settings.json` และ **ขออนุญาตก่อนแก้**
2. ลบ `tools/office-hook.py` และ `tests/test_office_hook.py` (fixture สำหรับเทียบรูปแบบเก็บไว้ใน `mods/office/tests/fixtures/`)
3. แก้ `models/README.md`/คำแนะนำที่อ้างถึง hook เดิม ให้ชี้ไปที่ mod

## ความเสี่ยงที่ต้องพิสูจน์ก่อน (Task แรก)

1. `classic.*` ทุกตัวในรายการถึง mod ได้โดยไม่มี hook ใน settings.json และ `classic.PreToolUse`/`PostToolUse` ของ subagent มี `agent_id`
2. `$.process.run` คืนทันทีเมื่อ server ถูกส่งไป background (`nohup … &`) และ server ยังอยู่หลัง hook จบ

ถ้าข้อ 1 ไม่จริง: คง `office-hook.py` + hook ใน settings ไว้เขียน feed และให้ mod ทำแค่ `/office` กับ status line (status อ่านจาก `classic.*` ที่มีหรือ `tool.call`/`agent` events ของ mod เอง)
ถ้าข้อ 2 ไม่จริง: ใช้ `$.process.spawn` ที่ผูกกับ session และไม่ปิด stream จนกว่า `session.end`

## การทดสอบ

`claude plugin test mods/office` (`*.test.ts` ด้วย `claude-code/testing`):
- **feed ตรงรูปแบบ**: fixture ชุดหนึ่ง (event ดิบ → บรรทัดที่ `office-hook.py` สร้าง, ยกเว้น `ts`) สร้างจากสคริปต์ Python ก่อนลบ ทุก event ต้องได้บรรทัดเดียวกัน
- **เขียนลงไฟล์**: event หนึ่งตัวทำให้ `$.process.run` ถูกเรียกด้วย argv append และ stdin ที่ถูกต้อง; `officeDir` ไม่มีอยู่ ไม่เรียกและ toast ครั้งเดียว
- **feed ไม่ block**: `$.process.run` throw แล้ว hook ยังคืนผลของ `next(e)`
- **`/office`**: server ตอบอยู่แล้ว ไม่ spawn และเปิดเบราว์เซอร์; ไม่ตอบ spawn ครั้งเดียว เก็บ PID; หน้า office ไม่มี ตอบข้อความแนะนำ; `session.end` ฆ่าเฉพาะ PID ที่ mod เปิด
- **status line**: dispatch general 3 ตัว → ข้อความมี `general③` และ `3 คนทำงาน`; Notification permission → ขึ้นต้น `🔔`; event ถัดไป → หาย; Stop → ล้างหลัง 5 วินาที (clock จำลอง); `statusLine: off` ไม่เรียก
- ตรวจด้วย `claude plugin validate mods/office` และ type-check

ตรวจจริง: ติดตั้ง mod (`claude plugin install office@custom-claude-mods`), เปิด session ใหม่, พิมพ์ `/office`, สั่งงาน subagent แล้วดู office และ status line
