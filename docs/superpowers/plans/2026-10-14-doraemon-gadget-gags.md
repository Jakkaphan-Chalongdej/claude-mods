# Doraemon Gadget Gags Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** เพิ่มลูกเล่นของวิเศษที่ผูกกับ event จริงของ Claude Code ใน Doraemon Office: แยกร่างด้วยหุ่นก๊อปปี้ (A), มุกจาก event เดิม (B), กระจกพลิกโลกสำหรับ worktree (C) และ hook ใหม่ รออนุมัติ / ย่อความจำ (D)

**Architecture:** ทุกอย่างอยู่ใน `agent-office-doraemon.html` ไฟล์เดียว (classic script, three.js r128 แบบ global) agent เปลี่ยนจาก 6 ตัวตายตัวเป็นรายการที่โคลนเข้าออกได้ และแต่ละร่างถืองานหลายชิ้นผ่าน `a.jobs` (Map) มุกทั้งหมดผ่านประตู `gag()` และรันใน `afterEvent()` หลังจาก event ตั้งสถานะเสร็จแล้ว การทดสอบใช้ in-page checks (`tests/office-checks.js`) ที่ป้อน event ตรงเข้า `onEvent()` และเดินเวลาเองผ่าน `stepWorld()`

**Tech Stack:** HTML + three.js r128 (CDN), Python 3 stdlib (hook, fake feed, unittest), Blender 4 (โมเดลกระจก)

**Spec:** `docs/superpowers/specs/2026-10-14-doraemon-gadget-gags-design.md`

## Global Constraints

- หน้าเว็บยังเป็นไฟล์เดียว `agent-office-doraemon.html` ไม่มี build step ไม่เพิ่มไลบรารี ใช้ three.js r128 จาก CDN ที่ pin ไว้แล้ว
- Python ใช้ stdlib เท่านั้น (`tools/office-hook.py`, `tools/fake-events.py`, `tests/test_office_hook.py`)
- ข้อความใน UI เป็นภาษาไทย ชื่อของวิเศษตาม Thai Doraemon wiki
- ทุกการเคลื่อนไหวใหม่ต้องมีทาง `REDUCED` (ไม่มีการลอย/สั่น/อนุภาค เหลือ fade หรือย้ายตำแหน่งตรง ๆ)
- สถานะไม่สื่อด้วยสีอย่างเดียว ต้องมีไอคอนหรือคำกำกับ
- แยกร่างได้สูงสุด 3 ร่างต่อตัวละคร (ตัวจริง + โคลน 2) ชื่อโคลน `<name>②` / `<name>③` เกินนั้นร่างสุดท้ายรับงานเพิ่มและแสดง `×N`
- Cooldown: panic 180 วิ, timemachine 60 วิ, compact 30 วิ; ปาร์ตี้และรออนุมัติไม่มี cooldown
- แก้ `~/.claude/settings.json` ได้ก็ต่อเมื่อแสดง diff ให้ผู้ใช้และผู้ใช้ตอบตกลงในแชตแล้ว
- โฟลเดอร์นี้ยังไม่เป็น git repo: ขั้น "Commit" ทำเฉพาะเมื่อผู้ใช้อนุมัติ `git init` แล้ว ไม่งั้นข้าม
- ห้าม `dispose()` geometry ที่แชร์กัน: geometry ของ `SkeletonUtils.clone` แชร์กับตัวจริง และ Sprite ทุกตัวใช้ geometry กลางตัวเดียว ให้ dispose เฉพาะ material/texture ที่สร้างหรือ clone เอง และ geometry ที่สร้างเองเท่านั้น

### ส่วนที่ต่างจาก spec โดยตั้งใจ
- `a.jobs` เป็น `Map(stepKey → {use, started})` ตัวเดียว แทน `a.jobs` (ตัวนับ) + `a.liveKeys` ใน spec
- แยก `castFor(type)` (หาตัวจริง ไม่สร้างโคลน ใช้กับ event ของ subagent ที่ไม่เคยเห็นตอนสั่ง) ออกจาก `bodyFor(type)` (ใช้ตอนสั่งงาน อาจสร้างโคลน)
- เพิ่ม URL flag `?test=1` (ปิด demo และการ poll feed) และ `?feed=<path>.jsonl` (อ่าน feed ปลอม) สำหรับการทดสอบ
- กระเป๋าตื่นตระหนกเขียน log ของตัวเอง 1 บรรทัด แล้ว `gadget()` เขียน "หยิบ…" ตามปกติอีก 1 บรรทัด

## Review Focus

1. subagent ชนิด custom หรือจาก plugin ที่ลงห้องซึ่งมีที่ยืนแค่ 2 จุด (เช่น `claude-security:scan-researcher` ×3 → คุณครู, คุณครู②, คุณครู③ ในห้องตรวจงาน) ทุกร่างต้องยืนคนละที่ ไม่ซ้อนกัน → test ใน Task 4
2. tool event จาก subagent ที่ office ไม่เคยเห็นตอนสั่ง (พลาด `PreToolUse Agent` ไป) ต้องขยับตัวจริง และต้องไม่สร้างโคลน → test ใน Task 4
3. ผู้ใช้คลิกเลือกโคลนในแผงทีมไว้ แล้วโคลนรวมร่างหายไป: selection ต้องล้าง กล้องหยุดตาม ไม่มี error → test ใน Task 4
4. session ใหม่เข้ามาแทนตอนโคลนยังเดินกลับไม่ถึง: โคลนต้องหายทันที `agents.length` กลับเป็น 6 → test ใน Task 4
5. งานที่จบก่อน `SubagentStart` มาถึง (ผลของ background launch): pending ของงานนั้นต้องถูกทิ้ง ไม่งั้น `SubagentStart` ที่มาทีหลังจะผูกกับร่างที่หายไปแล้ว → test ใน Task 3

---

## File Structure

| ไฟล์ | หน้าที่ |
|---|---|
| `agent-office-doraemon.html` (แก้) | ทุก logic ของ office: URL flags, `stepWorld`, jobs/clones, gags, mirror, wait/compact |
| `tests/office-checks.js` (ใหม่) | in-page checks: helper ป้อน event + เดินเวลา + assert, และ checks ของทุก task |
| `tools/office-hook.py` (แก้) | เก็บ field ใหม่ `isolation`, `notification_type`, `message`, `trigger`; รองรับ `OFFICE_FEED` env สำหรับ test |
| `tests/test_office_hook.py` (ใหม่) | unittest ของ hook |
| `tools/blender/doraemon_gadgets.py` (แก้) | เพิ่มโมเดล `mirror-world` |
| `models/gadgets/mirror-world.glb` (สร้างจาก Blender) | โมเดลกระจกพลิกโลก |
| `tools/fake-events.py` (ใหม่) | เล่น session ปลอมลง `live/fake.jsonl` เพื่อดูมุกด้วยตาแบบ end-to-end |
| `~/.claude/settings.json` (แก้ หลังขออนุญาต) | ลงทะเบียน `Notification`, `PreCompact` ให้เรียก office hook |

### วิธีรัน in-page checks (ใช้ทุก task)
1. เปิด preview: `preview_start {name:"anime-office"}` (python http.server port 8765 จาก `.claude/launch.json`)
2. `navigate` ไป `http://localhost:8765/agent-office-doraemon.html?test=1` (ทุกครั้งที่แก้ html ให้ navigate ใหม่เพื่อโหลดใหม่)
3. รอให้โหลดเสร็จ: `javascript_tool` → `await new Promise(r=>{ const t=setInterval(()=>{ if(window.OFFICE_READY){ clearInterval(t); r(); } },200); setTimeout(()=>{ clearInterval(t); r(); },30000); }); window.OFFICE_READY?'ready':'timeout'`
4. รัน: `javascript_tool` →
   ```js
   (0,eval)(await (await fetch('tests/office-checks.js',{cache:'no-store'})).text()); await OFFICE.run()
   ```
   ผลเป็นข้อความ `PASS …` / `FAIL … — เหตุผล` ทีละบรรทัด รันเฉพาะบางกลุ่มด้วย `await OFFICE.run('clones')` (ตัวกรองคือคำขึ้นต้นชื่อ check)
5. ตรวจ console: `read_console_messages {onlyErrors:true}` ต้องว่าง

---

### Task 1: Test harness และ URL flags

**Files:**
- Modify: `agent-office-doraemon.html` (ส่วนต้น script บรรทัด ~143–144, `FEED` ~1354, `boot` ~1852–1867, `loop` ~1869–1883)
- Create: `tests/office-checks.js`

**Interfaces:**
- Produces: `QS`, `TEST`, `REDUCED` (บังคับได้ด้วย `?reduced=1`), `FEED` (จาก `?feed=`), `SIM_T` (เวลาจำลองสะสม วินาที), `stepWorld(dt, raw)`, `window.OFFICE_READY`
- Produces (tests): `window.OFFICE` = `{checks, ev(name, extra), prompt(text), dispatch(type, desc, extra) → tool_use_id, start(type) → agent_id, tool(id, type, tool, input), stop(id, type), advance(sec) (async), reset() (async), eq(a,b,msg), ok(v,msg), run(prefix?) → string}`

- [ ] **Step 1: เขียน harness และ check แรก (ยังรันไม่ได้เพราะยังไม่มี `stepWorld`/`?test`)**

สร้าง `tests/office-checks.js`:
```js
// In-page checks for agent-office-doraemon.html. Open the page with ?test=1, then in the browser pane run:
//   (0,eval)(await (await fetch('tests/office-checks.js',{cache:'no-store'})).text()); await OFFICE.run()
// Each check feeds hook events straight into onEvent() and drives the world by hand (the render loop is held at speed 0).
(() => {
  const T = window.OFFICE = { checks: {}, ts: 1e9 };
  let n = 0;
  T.ev = (name, extra={}) => onEvent({ts: T.ts += .01, hook_event_name: name, session_id: 'test', cwd: '/proj', ...extra});
  T.prompt = text => T.ev('UserPromptSubmit', {prompt: text});
  T.dispatch = (type, desc, extra={}) => { const use = 'use' + (++n);
    T.ev('PreToolUse', {tool_name: 'Agent', tool_use_id: use, input: {subagent_type: type, description: desc, ...extra}}); return use; };
  T.start = type => { const id = 'ag' + (++n); T.ev('SubagentStart', {agent_id: id, agent_type: type}); return id; };
  T.tool = (id, type, tool, input={}) => T.ev('PreToolUse', {agent_id: id, agent_type: type, tool_name: tool, tool_use_id: 't' + (++n), input});
  T.stop = (id, type) => T.ev('SubagentStop', {agent_id: id, agent_type: type});
  T.advance = async sec => { for(let i = 0; i < sec / .05; i++){ stepWorld(.05, .05); if(i % 10 === 0) await new Promise(r => setTimeout(r)); } };
  T.reset = async () => { speed = 0; paused = false; goLive(); await T.advance(12); };
  T.eq = (a, b, msg) => { if(a !== b) throw new Error(`${msg}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
  T.ok = (v, msg) => { if(!v) throw new Error(msg); };
  T.run = async only => { const out = [];
    for(const [k, fn] of Object.entries(T.checks)){ if(only && !k.startsWith(only)) continue;
      try{ await T.reset(); await fn(T); out.push('PASS ' + k); }catch(e){ out.push('FAIL ' + k + ' — ' + e.message); } }
    speed = 1; return out.join('\n'); };

  T.checks['baseline: one general works in the lab, rests, leaves nothing behind'] = async T => {
    const base = scene.children.length;
    T.prompt('งานทดสอบ'); T.dispatch('general-purpose', 'แก้ไฟล์'); const id = T.start('general-purpose');
    T.tool(id, 'general-purpose', 'Edit', {file_path: '/proj/a.ts'}); await T.advance(10);
    T.eq(byName('general').liveDept, 'eng', 'general works in the gadget lab');
    T.stop(id, 'general-purpose'); T.ev('Stop'); await T.advance(15);
    T.eq(LIVE.busy.general, false, 'general is free again');
    T.eq(agents.length, 6, 'six agents');
    T.eq(scene.children.length, base, 'nothing left in the scene');
  };
})();
```

- [ ] **Step 2: รัน check ให้เห็นว่าพัง**

ทำตาม "วิธีรัน in-page checks" ข้อ 1–4
Expected: ข้อ 3 ค้าง/timeout เพราะยังไม่มี `OFFICE_READY` หรือ ข้อ 4 ได้ `FAIL baseline… — stepWorld is not defined`

- [ ] **Step 3: เพิ่ม URL flags**

แทนบรรทัด ~144:
```js
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
```
ด้วย:
```js
const QS = new URLSearchParams(location.search);
const TEST = QS.has('test');   // in-page checks: no demo, no feed polling (tests/office-checks.js drives everything)
const REDUCED = QS.has('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;
```
แทนบรรทัด ~1354:
```js
const FEED = 'live/events.jsonl';
```
ด้วย:
```js
// ?feed=live/fake.jsonl reads a scripted session from tools/fake-events.py instead of the real hook feed
const FEED = /^[\w-]+(\/[\w-]+)*\.jsonl$/.test(QS.get('feed')||'') ? QS.get('feed') : 'live/events.jsonl';
```

- [ ] **Step 4: แยก loop เป็น `stepWorld` และให้ boot รู้จัก TEST**

แทนทั้งบล็อก `const clock=…` จนถึง `})();` ของ loop (บรรทัด ~1869–1883) ด้วย:
```js
const clock=new THREE.Clock(), tmp=new THREE.Vector3(); let techT=0, SIM_T=0;
// one step of the world; the render loop calls it every frame, tests/office-checks.js calls it to move time by hand
function stepWorld(dt, raw){
  SIM_T+=dt;
  if(FREEZE){ FREEZE.t-=dt; if(FREEZE.t<=0){ FREEZE=null; renderer.domElement.style.filter=''; } }
  [...agents].forEach(a=>{ if(FREEZE && a!==FREEZE.by) return; tick(a,dt); Object.values(a.skins).forEach(s=>s.mixer&&s.mixer.update(dt)); });
  for(let i=glows.length-1;i>=0;i--){ const g=glows[i]; g.t-=dt*.7; g.m.emissive.copy(g.c).multiplyScalar(Math.max(0,g.t)*.6); if(g.t<=0) glows.splice(i,1); }
  for(let i=fxs.length-1;i>=0;i--) if(!fxs[i](dt)) fxs.splice(i,1);
  if(!REDUCED && !paused) CLOUDS.forEach(c=>{ c.position.x+=c.userData.v*raw; if(c.position.x>110) c.position.x=-60; });
  if(!TEST){ idleT -= dt; if(idleT<=0){ idleT = 25+Math.random()*20;
    const resting = agents.filter(a=>a.room==='lounge' && !a.act && !a.plan.length);
    if(resting.length) useGadget(resting[Math.floor(Math.random()*resting.length)], 'idle'); } }
  techT+=dt; if(TECH.length) updateTech(dt, techT);
}
(function loop(){
  const raw=Math.min(clock.getDelta(),.05), dt=paused?0:raw*speed;
  stepWorld(dt, raw);
  if(selected){ tmp.copy(selected.g.position).sub(controls.target).multiplyScalar(REDUCED?1:Math.min(1,raw*4)); controls.target.add(tmp); camera.position.add(tmp); }
  updateLabels(); controls.update(); renderer.render(scene,camera); requestAnimationFrame(loop);
})();
```
ในฟังก์ชัน `boot` แทน:
```js
    log('ออฟฟิศเปิดแล้ว'); setTimeout(()=>{ if(!LIVE.on) newFeature(); }, 1500); pollFeed();
```
ด้วย:
```js
    log('ออฟฟิศเปิดแล้ว'); window.OFFICE_READY=true;
    if(TEST){ goLive(); return; }
    setTimeout(()=>{ if(!LIVE.on) newFeature(); }, 1500); pollFeed();
```

- [ ] **Step 5: รัน check ให้ผ่าน**

ทำตาม "วิธีรัน in-page checks" ข้อ 2–5
Expected: `PASS baseline: one general works in the lab, rests, leaves nothing behind` และ console ไม่มี error
ถ้า `nothing left in the scene` พัง ให้หาว่า object อะไรค้าง (`scene.children.slice(base)`) และรายงานก่อนทำต่อ เพราะเป็นของรั่วที่มีมาก่อน

- [ ] **Step 6: ตรวจว่าหน้าปกติยังทำงาน**

`navigate` ไป `http://localhost:8765/agent-office-doraemon.html` (ไม่มี flag) รอ 5 วิ แล้ว `read_page`: ป้าย mode เป็น DEMO หรือ LIVE และแผงทีมมี 6 รายการ, console ไม่มี error

- [ ] **Step 7: Commit**
```bash
git add agent-office-doraemon.html tests/office-checks.js
git commit -m "test: in-page checks harness and ?test/?reduced/?feed flags"
```

---

### Task 2: Hook เก็บ field ใหม่

**Files:**
- Modify: `tools/office-hook.py`
- Create: `tests/test_office_hook.py`

**Interfaces:**
- Produces: event ใน feed มี `input.isolation`, และ top-level `notification_type`, `message` (≤160 ตัวอักษร), `trigger`
- Produces: env `OFFICE_FEED` เปลี่ยนไฟล์ปลายทางของ hook (ใช้ใน test เท่านั้น)

- [ ] **Step 1: เขียน test ที่พัง**

สร้าง `tests/test_office_hook.py`:
```python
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
        lines = open(out, encoding='utf-8').read().splitlines() if os.path.exists(out) else []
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
```

- [ ] **Step 2: รันให้เห็นว่าพัง**

Run: `python3 -m unittest discover -s tests -p 'test_office_hook.py' -v`
Expected: `test_keeps_worktree_isolation` FAIL (KeyError `isolation` หรือไฟล์ไม่ถูกสร้างที่ temp เพราะยังไม่อ่าน `OFFICE_FEED`), `test_bad_input_never_fails_or_prints` PASS

- [ ] **Step 3: แก้ hook**

ใน `tools/office-hook.py` แทน:
```python
OUT = os.path.join(HERE, "..", "live", "events.jsonl")
```
ด้วย:
```python
OUT = os.environ.get("OFFICE_FEED") or os.path.join(HERE, "..", "live", "events.jsonl")   # OFFICE_FEED: tests only
```
ใน `TOOL_FIELDS` เพิ่ม `"isolation": 20,` ต่อท้าย `"query": 120,`
แทน:
```python
    for k in ("hook_event_name", "session_id", "agent_id", "agent_type", "tool_name", "tool_use_id", "cwd"):
        if data.get(k):
            ev[k] = data[k]
```
ด้วย:
```python
    for k in ("hook_event_name", "session_id", "agent_id", "agent_type", "tool_name", "tool_use_id", "cwd",
              "notification_type", "trigger"):
        if data.get(k):
            ev[k] = data[k]
    if data.get("message"):
        ev["message"] = trim(data["message"], 160)
```

- [ ] **Step 4: รันให้ผ่าน**

Run: `python3 -m unittest discover -s tests -p 'test_office_hook.py' -v`
Expected: 4 tests OK

- [ ] **Step 5: Commit**
```bash
git add tools/office-hook.py tests/test_office_hook.py
git commit -m "feat(hook): keep isolation, notification_type, message and trigger"
```

---

### Task 3: งานหลายชิ้นต่อร่าง และเลิกยืมตัวละคร

**Files:**
- Modify: `agent-office-doraemon.html` (`LIVE` ~1353, `castFor`/`homeDeptOf` ~1367–1377, `liveDo` ~1392, `liveRest` ~1403, `goLive` ~1430, `onEvent` ~1441–1530, `finishSub` ~1531, `makeAgent` ~1004, `drawBadge` ~983)
- Modify: `tests/office-checks.js`

**Interfaces:**
- Consumes: harness จาก Task 1
- Produces: `a.jobs: Map<stepKey, {use: string, started: boolean}>` บนทุก agent; `LIVE.keyOf: {[agent_id]: stepKey}`; `BASE_OF(type) → 'Explore'|'Plan'|'tester'|'reviewer'|'general'`; `castFor(type) → agent` (ตัวจริงเสมอ); `bodyFor(type) → agent` (Task 3: ตัวจริงเสมอ, Task 4 จะเปลี่ยน); `busyMove(a) → boolean`; `resetCrew()`; `finishSub(a, key)`; `a.badgeText: string`

- [ ] **Step 1: เขียน check ที่พัง**

ต่อท้าย `tests/office-checks.js` (ก่อน `})();` บรรทัดสุดท้าย):
```js
  T.checks['jobs: a busy general takes a second job instead of borrowing Dekisugi'] = async T => {
    T.prompt('สองงาน'); T.dispatch('general-purpose', 'งาน 1'); const a1 = T.start('general-purpose');
    T.dispatch('general-purpose', 'งาน 2'); const a2 = T.start('general-purpose');
    const g = byName('general');
    T.eq(g.jobs.size, 2, 'general holds two jobs'); T.eq(!!LIVE.busy.Explore, false, 'Explore is not borrowed');
    T.ok(g.badgeText.includes('×2'), 'badge shows ×2');
    await T.advance(6); T.stop(a1, 'general-purpose'); T.eq(LIVE.busy.general, true, 'still busy after one job');
    T.ok(!g.badgeText.includes('×'), 'counter gone with one job left');
    T.stop(a2, 'general-purpose'); T.eq(LIVE.busy.general, false, 'free after both');
    T.eq(feat.todo.filter(x => x.key && x.key.startsWith('sub:') && x.state === 'done').length, 2, 'both steps done');
  };
  // Review Focus 5
  T.checks['jobs: a background launch result before SubagentStart drops the pairing'] = async T => {
    T.prompt('พื้นหลัง'); const u = T.dispatch('general-purpose', 'งานพื้นหลัง');
    T.ev('PostToolUse', {tool_name: 'Agent', tool_use_id: u});
    T.eq(byName('general').jobs.size, 0, 'the job ended'); T.eq(LIVE.pending.length, 0, 'nothing left to pair');
    T.start('general-purpose'); T.eq(Object.keys(LIVE.bound).length, 0, 'a late start binds to nobody');
  };
```

- [ ] **Step 2: รันให้เห็นว่าพัง**

รัน `await OFFICE.run('jobs')`
Expected: `FAIL jobs: a busy general… — Cannot read properties of undefined (reading 'size')`

- [ ] **Step 3: แทน `castFor` และ `homeDeptOf`**

แทนบรรทัด `// which character plays a subagent type` จนถึง `const homeDeptOf = …;` (บรรทัด ~1367–1377; `homeDeptOf` ไม่มีใครเรียก ลบทิ้ง) ด้วย:
```js
// which character plays a subagent type
const BASE_OF = type => { const t=(type||'').toLowerCase();
  return /explore|search|research/.test(t)?'Explore' : /plan|architect/.test(t)?'Plan'
       : /test|qa/.test(t)?'tester' : /review|security|audit/.test(t)?'reviewer' : 'general'; };
// the body for events from a subagent the office never saw dispatched: always the real character
const castFor = type => byName(BASE_OF(type));
// the body that takes a newly dispatched job; a busy body takes it too and shows ×N
function bodyFor(type){ return castFor(type); }
```

- [ ] **Step 4: เพิ่ม `busyMove` / `resetCrew` และใช้แทนเงื่อนไข `mid` เดิม**

แทนบรรทัด `const LIVE = {…};` ด้วย:
```js
const LIVE = {on:false, lastTs:0, session:null, lastAt:0, stopped:false, bound:{}, keyOf:{}, pending:[], busy:{}, lastPoll:0};
// an agent in the middle of a move that must finish first (a flight, the Anywhere Door, or a pinned moment)
const busyMove = a => !!a.act && ((a.act.type==='go' && !!(a.act.flight||a.act.portal)) || !!a.act.pin);
// forget every subagent job (a new prompt, or another session took over)
function resetCrew(){ LIVE.bound={}; LIVE.keyOf={}; LIVE.pending=[]; LIVE.busy={}; agents.forEach(a=>a.jobs.clear()); }
```
ใน `liveDo` แทน `const mid = cur && cur.type==='go' && (cur.flight||cur.portal);` ด้วย `const mid = busyMove(a);`
ใน `liveRest` แทน `const mid = a.act && a.act.type==='go' && (a.act.flight||a.act.portal);` ด้วย `const mid = busyMove(a);`
ใน `goLive` แทน `const mid = a.act && a.act.type==='go' && (a.act.flight||a.act.portal); a.plan=[]; if(!mid) a.act=null;` ด้วย `a.plan=[]; if(!busyMove(a)) a.act=null;` และเพิ่ม `resetCrew();` เป็นบรรทัดแรกหลัง `setMode(true);`

- [ ] **Step 5: ให้ agent มี `jobs` และป้ายแสดง ×N**

ใน `makeAgent` แทน `plan:[], act:null, room:'lounge',` ด้วย `plan:[], act:null, jobs:new Map(), room:'lounge',`
ใน `drawBadge` แทน:
```js
  g.font='500 30px "IBM Plex Sans Thai"'; const txt=`${a.name}  ${st.g==='z'?'·':st.g} ${st.short}`; const w=Math.min(c.width, g.measureText(txt).width+34);
```
ด้วย:
```js
  const more = a.jobs && a.jobs.size>1 ? ` ×${a.jobs.size}` : '';
  g.font='500 30px "IBM Plex Sans Thai"'; const txt=`${a.name}${more}  ${st.g==='z'?'·':st.g} ${st.short}`; a.badgeText=txt;
  const w=Math.min(c.width, g.measureText(txt).width+34);
```

- [ ] **Step 6: แก้ `onEvent` ให้ใช้ `jobs`**

ใน `onEvent`:
1. บรรทัด UserPromptSubmit: แทน `LIVE.bound={}; LIVE.pending=[]; LIVE.busy={};` ด้วย `resetCrew();`
2. บรรทัดสลับ session: แทน `LIVE.session=e.session_id; LIVE.bound={}; LIVE.pending=[]; LIVE.busy={}; feat=null;` ด้วย `LIVE.session=e.session_id; resetCrew(); feat=null;`
3. แทนบล็อก `// a subagent being dispatched by main` ทั้งบล็อก (ถึง `return; }` ของมัน) ด้วย:
```js
  // a subagent being dispatched by main
  if(name==='PreToolUse' && (tool==='Agent'||tool==='Task') && !e.agent_id){
    const type=input.subagent_type||'general-purpose', desc=input.description||type, a=bodyFor(type);
    const key='sub:'+(e.tool_use_id||`${a.name}-${e.ts}`), first=!a.jobs.size;
    a.jobs.set(key, {use:e.tool_use_id, started:false}); LIVE.busy[a.name]=true;
    LIVE.pending.push({type, a, key});
    const custom = !/^(general-purpose|Explore|Plan)$/.test(type);
    const stp=liveStep(key, a.dept, custom?type:D[a.dept].th, desc, a.name); if(stp) stp.custom=custom;
    liveDo(m,'hq','◆','สั่งงาน',`สั่ง ${esc(a.name)}: ${esc(desc)}`); useGadget(m,'handoff');
    log(`${nameHTML(m)} → ${nameHTML(a)} · ${esc(desc)}`);
    if(first){ setState(a,'▤','รับงาน',esc(desc)); liveDo(a, a.dept, '▤', 'รับงาน', esc(desc)); }
    else setState(a,'▤','รับงานเพิ่ม',esc(desc));
    return;
  }
```
4. แทนบล็อก `SubagentStart` ด้วย:
```js
  if(name==='SubagentStart' && e.agent_id){
    const i=LIVE.pending.findIndex(p=>p.type===e.agent_type); const p=LIVE.pending.splice(i<0?0:i,1)[0];
    if(p){ LIVE.bound[e.agent_id]=p.a; LIVE.keyOf[e.agent_id]=p.key; const j=p.a.jobs.get(p.key); if(j) j.started=true; }
    return;
  }
```
5. ในบล็อก tool call ของ subagent แทน `const st=feat && feat.todo.find(x=>x.key===a.liveKey);` ด้วย `const st=feat && feat.todo.find(x=>x.key===LIVE.keyOf[e.agent_id]);`
6. แทนบรรทัด `const a=agents.find(x=>x.liveUse===e.tool_use_id); if(a && LIVE.busy[a.name] && !a.liveStarted) finishSub(a);` ด้วย:
```js
    const a=agents.find(x=>[...x.jobs.values()].some(j=>j.use===e.tool_use_id));
    if(a){ const [key, j]=[...a.jobs].find(([,j])=>j.use===e.tool_use_id); if(!j.started) finishSub(a, key); }
```
7. แทนบล็อก `SubagentStop` ข้างใน (`const a=LIVE.bound…` ถึง `delete LIVE.bound[e.agent_id];`) ด้วย:
```js
    const a=LIVE.bound[e.agent_id], key=LIVE.keyOf[e.agent_id]; if(a && key) finishSub(a, key);
    delete LIVE.bound[e.agent_id]; delete LIVE.keyOf[e.agent_id];
```
8. ในบล็อก `Stop` แทน `agents.filter(a=>LIVE.busy[a.name]).forEach(a=>finishSub(a));` ด้วย `agents.filter(a=>a.jobs.size).forEach(a=>[...a.jobs.keys()].forEach(k=>finishSub(a,k)));`

- [ ] **Step 7: เขียน `finishSub` ใหม่**

แทนฟังก์ชัน `finishSub` ทั้งฟังก์ชันด้วย:
```js
function finishSub(a, key){
  if(!a.jobs.delete(key)) return;
  LIVE.pending=LIVE.pending.filter(p=>p.key!==key);   // a job that ended before its SubagentStart must not pair later
  liveClose(key);
  log(`${nameHTML(a)} → ${nameHTML(byName('main'))} · <span class="k" style="color:var(--ok)">DONE</span>`);
  if(a.jobs.size){ drawBadge(a); return; }            // still holding other jobs
  LIVE.busy[a.name]=false;
  liveRest(a,'ส่งผลคืน main');
  const m=byName('main'); if(!agents.some(x=>LIVE.busy[x.name])) liveDo(m,'hq','◆','รวมผล','รวมผลจากทีม');
}
```
ตรวจด้วย `grep -n "liveKey\|liveUse\|liveStarted\|homeDeptOf" agent-office-doraemon.html` ต้องไม่เหลือผลลัพธ์

- [ ] **Step 8: รันให้ผ่าน**

โหลดหน้าใหม่ (`?test=1`) แล้วรัน `await OFFICE.run()`
Expected: PASS ทั้ง 3 check, console ไม่มี error

- [ ] **Step 9: Commit**
```bash
git add agent-office-doraemon.html tests/office-checks.js
git commit -m "feat(office): bodies hold several subagent jobs (×N), stop borrowing other characters"
```

---

### Task 4: แยกร่างด้วยหุ่นก๊อปปี้ (live)

**Files:**
- Modify: `agent-office-doraemon.html` (`furnishTech` ส่วน per-agent ~871–882, `liveStation` ~1390, `liveRest` ~1403, `bodyFor` จาก Task 3, `resetCrew` จาก Task 3, dispatch ใน `onEvent`, `renderTeam` ~1197, CSS `.team` ~62, `boot` warm cache ~1861; เพิ่มส่วนใหม่ `// ───── copy robot: clones ─────` ต่อจาก `ACTIONS`)
- Modify: `tests/office-checks.js`

**Interfaces:**
- Consumes: `a.jobs`, `busyMove`, `resetCrew`, `bodyFor`, `castFor`, `BASE_OF`, `finishSub(a,key)` จาก Task 3
- Produces: `makeTech(a)`, `removeTech(a)`, `fadeObj(obj, from, to, dur, done?, own?)`, `makeClone(base, n) → agent`, `splitFrom(base, n) → clone` (เล่นภาพแยกร่าง และตั้ง `clone.fresh=true`), `mergeClone(c)`, `removeClone(c)`, `MAX_CLONES = 2`, `CIRCLED = ['','','②','③']`; field ของโคลน `{clone:true, base, n, merging, nose}`; `a.liveSt` (สถานีที่ร่างนั้นจองอยู่)

- [ ] **Step 1: เขียน checks ที่พัง**

ใน `tests/office-checks.js` ลบ check `'jobs: a busy general takes a second job instead of borrowing Dekisugi'` (ตอนนี้งานที่สองต้องได้โคลน ไม่ใช่ซ้อนบนตัวจริง; ×N ทดสอบใน `clones: eight generals…` แทน) แล้วต่อท้าย:
```js
  const gen = 'general-purpose';
  T.checks['clones: three generals get Nobita, ② and ③ at their own desks'] = async T => {
    const base = scene.children.length;
    T.prompt('สามงาน'); const ids = [1, 2, 3].map(i => { T.dispatch(gen, 'งาน ' + i); return T.start(gen); });
    ids.forEach(id => T.tool(id, gen, 'Edit', {file_path: '/proj/x.ts'}));
    T.eq(agents.length, 8, 'two clones joined'); T.ok(byName('general②') && byName('general③'), 'clones are named ② and ③');
    T.eq(!!LIVE.busy.Explore, false, 'nobody borrowed');
    T.ok($('team').textContent.includes('หุ่นก๊อปปี้'), 'clones listed in the team panel');
    await T.advance(12);
    const spots = ['general', 'general②', 'general③'].map(n => byName(n).liveSt);
    T.eq(new Set(spots).size, 3, 'each body has its own desk'); T.ok(spots.every(s => s.room === 'eng'), 'all in the gadget lab');
    ids.forEach(id => T.stop(id, gen)); T.ev('Stop'); await T.advance(25);
    T.eq(agents.length, 6, 'clones merged back'); T.eq(scene.children.length, base, 'nothing left behind');
  };
  T.checks['clones: eight generals cap at three bodies, ③ shows ×6'] = async T => {
    T.prompt('แปดงาน'); const ids = [...Array(8)].map((_, i) => { T.dispatch(gen, 'งาน ' + i); return T.start(gen); });
    T.eq(agents.length, 8, 'still only two clones'); const c3 = byName('general③');
    T.eq(c3.jobs.size, 6, '③ holds the overflow'); T.ok(c3.badgeText.includes('×6'), 'badge shows ×6');
    T.stop(ids[7], gen); T.ok(c3.badgeText.includes('×5'), 'counter goes down');
    ids.slice(0, 7).forEach(id => T.stop(id, gen)); await T.advance(25); T.eq(agents.length, 6, 'all merged');
  };
  T.checks['clones: two explorers clone Dekisugi, the general stays himself'] = async T => {
    T.prompt('ค้นสองทาง'); T.dispatch('Explore', 'ค้น A'); T.start('Explore'); T.dispatch('Explore', 'ค้น B'); T.start('Explore');
    T.dispatch(gen, 'แก้'); T.start(gen);
    T.ok(byName('Explore②'), 'Explore② exists'); T.eq(agents.length, 7, 'one clone only'); T.eq(LIVE.busy.general, true, 'Nobita took the general job');
  };
  T.checks['clones: a clone walking home takes the next job'] = async T => {
    T.prompt('ต่องาน'); T.dispatch(gen, 'งาน 1'); T.start(gen); T.dispatch(gen, 'งาน 2'); const b = T.start(gen);
    await T.advance(8); T.stop(b, gen); await T.advance(1);
    T.dispatch(gen, 'งาน 3'); T.start(gen);
    T.eq(agents.length, 7, 'reused ② instead of making a new clone'); await T.advance(10);
    T.ok(byName('general②') && byName('general②').jobs.size === 1, '② is working again');
  };
  T.checks['clones: a new prompt removes clones at once'] = async T => {
    T.prompt('งาน'); T.dispatch(gen, '1'); T.start(gen); T.dispatch(gen, '2'); T.start(gen);
    T.prompt('งานใหม่'); T.eq(agents.length, 6, 'clones gone immediately');
  };
  // Review Focus 1
  T.checks['clones: three reviewers in a two-desk room stand apart'] = async T => {
    const t = 'claude-security:scan-researcher';
    T.prompt('ตรวจ'); [1, 2, 3].forEach(i => { T.dispatch(t, 'ตรวจ ' + i); T.start(t); });
    await T.advance(14); const P = ['reviewer', 'reviewer②', 'reviewer③'].map(n => byName(n).g.position);
    T.ok(P[0].distanceTo(P[1]) > .5 && P[0].distanceTo(P[2]) > .5 && P[1].distanceTo(P[2]) > .5, 'no two bodies overlap');
  };
  // Review Focus 2
  T.checks['clones: events from an unseen subagent move the real character, never clone'] = async T => {
    T.prompt('ผี'); T.dispatch(gen, 'งานจริง'); T.start(gen);
    T.tool('ghost', gen, 'Edit', {file_path: '/proj/g.ts'}); T.tool('ghost2', gen, 'Read', {file_path: '/proj/h.ts'});
    T.eq(agents.length, 6, 'no clone for unseen subagents');
  };
  // Review Focus 3
  T.checks['clones: a selected clone that merges clears the selection'] = async T => {
    T.prompt('เลือก'); T.dispatch(gen, '1'); T.start(gen); T.dispatch(gen, '2'); const b = T.start(gen);
    selected = byName('general②'); renderTeam(); T.stop(b, gen); await T.advance(20);
    T.eq(selected, null, 'selection cleared'); T.ok(!byName('general②'), 'clone gone');
  };
  // Review Focus 4
  T.checks['clones: another session taking over removes clones'] = async T => {
    T.prompt('งาน'); T.dispatch(gen, '1'); T.start(gen); T.dispatch(gen, '2'); T.start(gen); T.ev('Stop');
    onEvent({ts: T.ts += .01, hook_event_name: 'PreToolUse', session_id: 'other', tool_name: 'Read', input: {file_path: '/x'}});
    T.eq(agents.length, 6, 'clones gone when the other session takes over');
  };
```

- [ ] **Step 2: รันให้เห็นว่าพัง**

รัน `await OFFICE.run('clones')`
Expected: `FAIL clones: three generals… — two clones joined: expected 8, got 6` (และ check อื่นพังคล้ายกัน)

- [ ] **Step 3: แยก per-agent tech ออกเป็น `makeTech` / `removeTech`**

ใน `furnishTech` แทนตั้งแต่บรรทัดคอมเมนต์ `  // every agent: a holo floor ring …` จนถึง `}` ที่ปิด `furnishTech` (บรรทัดก่อน `function drawWorkScreen`) ด้วย:
```js
  // every agent: a holo floor ring with a soft light column, and a floating screen while it works
  agents.forEach(makeTech);
}
function makeTech(a){
  const ringM=holo(toColor('oklch(0.8 0.1 220)'),0), colM=holo(toColor('oklch(0.85 0.08 220)'),0);
  const ring=mesh(new THREE.RingGeometry(.5,.66,40), ringM, 0,.04,0); ring.rotation.x=-Math.PI/2;
  const padM=holo(toColor('oklch(0.8 0.1 220)'),0), pad=mesh(new THREE.CircleGeometry(.5,40), padM, 0,.035,0); pad.rotation.x=-Math.PI/2;
  const col=mesh(new THREE.CylinderGeometry(.5,.5,2.2,24,1,true), colM, 0,1.1,0);
  const c=document.createElement('canvas'); c.width=256; c.height=150;
  const tex=new THREE.CanvasTexture(c); tex.encoding=THREE.sRGBEncoding;
  const scr=new THREE.Sprite(new THREE.SpriteMaterial({map:tex, transparent:true, opacity:0, depthWrite:false}));
  scr.scale.set(1.5,.88,1); scr.renderOrder=3; scene.add(scr);
  a.tech={ring, ringM, pad, padM, col, colM, scr, c, tex, lv:0, redraw:0};
}
function removeTech(a){
  const T=a.tech; if(!T) return;
  // sprites share one geometry: only dispose the meshes' own geometry
  [T.ring,T.pad,T.col,T.scr].forEach(o=>{ scene.remove(o); if(!o.isSprite) o.geometry.dispose(); o.material.dispose(); });
  T.tex.dispose(); a.tech=null;
}
```

- [ ] **Step 4: `liveStation` จองโต๊ะไม่ให้ร่างซ้อนกัน**

แทนบรรทัด `function liveStation(a, dept){ … }` ด้วย:
```js
// a free spot in the room for this body; when every spot is taken, stand beside one of them
function liveStation(a, dept){
  const L=LIVE_STATION[dept].map(k=>S[k]), start=(a.i + (a.liveHop=(a.liveHop||0)+1)) % L.length;
  const used=new Set(agents.filter(x=>x!==a && x.liveDept===dept && x.liveSt).map(x=>x.liveSt.base||x.liveSt));
  for(let k=0;k<L.length;k++){ const st=L[(start+k)%L.length]; if(!used.has(st)) return a.liveSt=st; }
  const st=L[start], side=new THREE.Vector3(Math.cos(st.face),0,-Math.sin(st.face));
  const crowd=agents.filter(x=>x!==a && x.liveSt && x.liveSt.base===st).length;
  return a.liveSt={...st, pos:st.pos.clone().addScaledVector(side,.9*(crowd+1)), base:st};
}
```
ใน `liveRest` แทน `a.plan=[]; if(!mid) a.act=null; a.liveDept=null;` ด้วย `a.plan=[]; if(!mid) a.act=null; a.liveDept=null; a.liveSt=null;`

- [ ] **Step 5: เขียนส่วนโคลน**

เพิ่มต่อจากปีกกาปิดของ `const ACTIONS = { … };` (และลบฟังก์ชัน `copyOf` เดิมทิ้ง จะลบ `'copy-robot'` ใน `ACTIONS` ใน Task 5):
```js
// ───────────── copy robot (หุ่นก๊อปปี้): a busy character splits into numbered copies ─────────────
const MAX_CLONES = 2, CIRCLED = ['','','②','③'];
const NOSE_Y = .8, NOSE_Z = .14;   // the copy robot's red nose, as fractions of the body height
// fade an object's materials; own=true when the materials already belong to this object alone
function fadeObj(obj, from, to, dur, done, own){
  const mats=[];
  obj.traverse(o=>{ if(!o.isMesh) return;
    if(!own) o.material = Array.isArray(o.material) ? o.material.map(m=>m.clone()) : o.material.clone();
    [].concat(o.material).forEach(m=>{ m.transparent=true; m.opacity=from; mats.push(m); }); });
  let t=0; fxs.push(dt=>{ t+=dt; const k=Math.min(1,t/dur); mats.forEach(m=>m.opacity=from+(to-from)*k);
    if(k>=1){ if(to>=1) mats.forEach(m=>m.transparent=false); done&&done(); return false; } return true; });
}
function makeClone(base, n){
  const root=THREE.SkeletonUtils.clone(base.skin.root), holder=new THREE.Group(), g=new THREE.Group();
  root.traverse(o=>{ if(o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(m=>m.clone()) : o.material.clone(); });
  holder.add(root); g.add(holder); scene.add(g);
  const mixer = base.skin.mixer ? new THREE.AnimationMixer(root) : null, actions={};
  if(mixer) for(const k in base.skin.actions) actions[k]=mixer.clipAction(base.skin.actions[k].getClip());
  const sk={root, mixer, actions, alias:{...base.skin.alias}, holder};
  const paper=base.paper.clone(); paper.material=base.paper.material.clone(); paper.visible=false; g.add(paper);
  const hgt=new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()).y;
  const nose=new THREE.Mesh(new THREE.SphereGeometry(.06,12,10), new THREE.MeshLambertMaterial({color:toColor('oklch(0.6 0.2 28)')}));
  nose.position.set(0, hgt*NOSE_Y, hgt*NOSE_Z); g.add(nose);
  const a={name:base.name+CIRCLED[n], dept:base.dept, h:base.h, role:`${base.role.split(' · ')[0]} ${CIRCLED[n]} · หุ่นก๊อปปี้`,
    clone:true, base, n, i:base.i+10*(n-1), g, paper, nose, skins:{base:sk}, skin:sk, plan:[], act:null, jobs:new Map(),
    room:base.room, home:base.home, state:{g:'🤖', short:'แยกร่าง', long:'เพิ่งแยกร่างจากหุ่นก๊อปปี้', idle:false}};
  const side=new THREE.Vector3(Math.cos(base.g.rotation.y),0,-Math.sin(base.g.rotation.y));
  g.position.copy(base.g.position).setY(0).addScaledVector(side,1.1); g.rotation.y=base.g.rotation.y;
  badge(a); play(a,'Idle'); agents.push(a); if(TECH.length) makeTech(a); renderTeam();
  return a;
}
// the real one presses the doll's nose: a puff of smoke, and the copy stands there
function splitFrom(base, n){
  const c=makeClone(base, n); c.fresh=true;
  c.act={type:'wait', dur:REDUCED?.1:.9, pin:true}; c.t=0;   // hold the copy still while it appears
  log(`${nameHTML(base)} แยกร่าง → ${nameHTML(c)}`);
  if(REDUCED){ fadeObj(c.skin.root,0,1,.4,null,true); return c; }
  const at=c.g.position.clone(); c.g.scale.setScalar(.001); play(base,'Pick',true);
  spawn('copy-robot', at.clone().setY(.5), .01).then(o=>{
    if(!o){ c.g.scale.setScalar(1); return; } popIn(o,2.4);
    hold(.5, ()=>{ particles(at.clone().setY(1),'oklch(0.95 0.01 90)',14,1.2,2); popOut(o,2.4);
      tween(.35, k=>c.g.scale.setScalar(Math.max(.001,k))); play(base, base.act&&base.act.anim||'Idle'); }); });
  return c;
}
// the copy shrinks back into the doll, which flies into Doraemon's pocket
function mergeClone(c){
  c.merging=true; setState(c,'🤖','รวมร่าง','กลับเข้ากระเป๋า'); log(`${nameHTML(c)} รวมร่างกลับเข้ากระเป๋า`);
  const m=byName('main'), done=()=>removeClone(c);
  if(REDUCED){ fadeObj(c.skin.root,1,0,.4,done,true); return; }
  tween(.35, k=>c.g.scale.setScalar(Math.max(.001,1-.7*k)), ()=>{
    const at=c.g.position.clone().setY(.5); c.g.visible=false;
    spawn('copy-robot', at, 1.5).then(o=>{ if(!o){ done(); return; }
      const pocket=m.g.position.clone().setY(.75).addScaledVector(fwd(m),.3), d=at.distanceTo(pocket);
      arc(o, at, pocket, Math.min(1.6,.5+d/20), 1+d*.08, ()=>{ particles(pocket,'oklch(0.95 0.01 90)',8,.6,1.2); scene.remove(o); done(); }); }); });
}
function removeClone(c){
  const i=agents.indexOf(c); if(i<0) return;
  agents.splice(i,1); scene.remove(c.g); c.g.remove(c.badge); removeTech(c);
  for(const id in LIVE.bound) if(LIVE.bound[id]===c){ delete LIVE.bound[id]; delete LIVE.keyOf[id]; }
  delete LIVE.busy[c.name]; if(selected===c) selected=null;
  // the skeleton clone shares its geometry with the real character: dispose only what this copy owns
  c.skin.root.traverse(o=>{ if(o.isMesh) [].concat(o.material).forEach(m=>m.dispose()); });
  c.badge.material.map.dispose(); c.badge.material.dispose(); c.paper.material.dispose();
  c.nose.geometry.dispose(); c.nose.material.dispose();
  renderTeam();
}
```

- [ ] **Step 6: `bodyFor` สร้างโคลน, `resetCrew` ลบโคลน, รวมร่างตอนจบงาน**

แทน `function bodyFor(type){ return castFor(type); }` ด้วย:
```js
// the real character if free, then an idle copy, then a new copy (up to MAX_CLONES), else the last copy takes it too (×N)
function bodyFor(type){
  const base=castFor(type);
  if(!LIVE.busy[base.name]) return base;
  const clones=agents.filter(x=>x.base===base).sort((p,q)=>p.n-q.n);
  const idle=clones.find(c=>!c.jobs.size && !c.merging); if(idle) return idle;
  if(clones.length<MAX_CLONES) return splitFrom(base, [2,3].find(k=>!clones.some(c=>c.n===k)));
  return clones[clones.length-1];
}
```
แทน `function resetCrew(){ … }` ด้วย:
```js
function resetCrew(){ LIVE.bound={}; LIVE.keyOf={}; LIVE.pending=[]; LIVE.busy={};
  agents.forEach(a=>a.jobs.clear()); agents.filter(a=>a.clone).forEach(removeClone); }
```
ใน `liveRest` แทน:
```js
  call(a,()=>{ a.paper.visible=false; setState(a,'z','พัก','พักที่ห้องนั่งเล่น'); go(a,a.home); call(a,()=>play(a,'Sit')); });
```
ด้วย:
```js
  call(a,()=>{ a.paper.visible=false; if(a.clone){ mergeClone(a); return; }
    setState(a,'z','พัก','พักที่ห้องนั่งเล่น'); go(a,a.home); call(a,()=>play(a,'Sit')); });
```
ใน dispatch ของ `onEvent` แทน `useGadget(m,'handoff');` ด้วย:
```js
    if(a.fresh){ a.fresh=false; gadget(m,'🤖','หุ่นก๊อปปี้','แยกร่างช่วยงาน'); } else useGadget(m,'handoff');
```
ใน `boot` แทน `Object.values(GADGETS).flat().forEach(g=>g[3]&&gadgetModel(g[3]));   // warm the gadget cache` ด้วย:
```js
    Object.values(GADGETS).flat().forEach(g=>g[3]&&gadgetModel(g[3])); gadgetModel('copy-robot');   // warm the gadget cache
```

- [ ] **Step 7: แผงทีมแสดงโคลนใต้ตัวจริง**

ใน `renderTeam` แทน:
```js
  $('team').innerHTML = agents.map(a=>{
    const st=a.state;
    return `<li data-n="${a.name}" class="${selected===a?'sel':''}" title="${a.role}">
      <div class="av" style="background:${cssHex(D[a.dept].col)}">${D[a.dept].glyph}</div>
```
ด้วย:
```js
  const order = agents.filter(a=>!a.clone).flatMap(a=>[a, ...agents.filter(c=>c.base===a).sort((p,q)=>p.n-q.n)]);
  $('team').innerHTML = order.map(a=>{
    const st=a.state;
    return `<li data-n="${a.name}" class="${selected===a?'sel':''}${a.clone?' clone':''}" title="${a.role}">
      <div class="av" style="background:${cssHex(D[a.dept].col)}">${a.clone?'🤖':D[a.dept].glyph}</div>
```
ใน CSS ต่อจากบรรทัด `.team li.drop{…}` เพิ่ม:
```css
.team li.clone{padding-left:26px}
```

- [ ] **Step 8: รันให้ผ่าน**

โหลดหน้าใหม่แล้ว `await OFFICE.run()`
Expected: PASS ทุก check (baseline, jobs background, clones ×9), console ไม่มี error

- [ ] **Step 9: ตรวจด้วยตา และจูนจมูก**

1. ในหน้า `?test=1` รัน: `(0,eval)(await (await fetch('tests/office-checks.js',{cache:'no-store'})).text()); await OFFICE.reset(); speed=1; OFFICE.prompt('ดูโคลน'); ['1','2','3'].forEach(i=>{ OFFICE.dispatch('general-purpose','งาน '+i); OFFICE.start('general-purpose'); }); 'ok'`
2. รอ ~8 วิ แล้วคลิก `general②` ในแผงทีม (กล้องตาม) และ `computer {action:"zoom"}` ที่ตัวละคร
3. ดูว่าจมูกแดงอยู่บนหน้า ถ้าไม่ตรง ปรับ `NOSE_Y` / `NOSE_Z` แล้วโหลดใหม่ (ตัวละครเป็นโมเดล cast เมื่อมี `models/cast/*.glb`)
4. ตรวจป้าย ②③ อยู่คนละความสูง และแผงทีมเยื้องโคลนเข้า แล้วเก็บ screenshot ไว้รายงาน

- [ ] **Step 10: Commit**
```bash
git add agent-office-doraemon.html tests/office-checks.js
git commit -m "feat(office): copy robot splits a busy character into numbered clones"
```

---

### Task 5: DEMO แยกร่างในขั้นเขียนโค้ด

**Files:**
- Modify: `agent-office-doraemon.html` (`STAGES` stage `eng` ~1237–1241, `GADGETS.edit` ~1572, `ACTIONS['copy-robot']` ~1679–1680)
- Modify: `tests/office-checks.js`

**Interfaces:**
- Consumes: `splitFrom(base, n)`, `mergeClone(c)` จาก Task 4
- Produces: `demoSplitWork(a, f)`

- [ ] **Step 1: เขียน check ที่พัง**

ต่อท้าย `tests/office-checks.js`:
```js
  T.checks['demo: the coder splits into three and merges back'] = async T => {
    LIVE.on = false;
    try{
      filesReset('demo-project');
      feat = {...FEATURES[0], stage: 2, pass: true, fixing: false, todo: STAGES.map(s => ({label: s.label, dept: s.dept, state: 'todo'}))};
      let most = 0; dispatch();
      for(let t = 0; t < 60 && feat.stage === 2; t += .5){ await T.advance(.5); most = Math.max(most, agents.length); }
      T.eq(most, 8, 'three bodies at once'); T.eq(feat.stage, 3, 'coding stage finished');
      await T.advance(6); T.eq(agents.length, 6, 'copies went back into the pocket');
    } finally { LIVE.on = true; }
  };
```

- [ ] **Step 2: รันให้เห็นว่าพัง**

รัน `await OFFICE.run('demo')`
Expected: `FAIL demo… — three bodies at once: expected 8, got 6`

- [ ] **Step 3: เขียน `demoSplitWork` และใช้ใน stage eng**

แทน stage `eng` ใน `STAGES`:
```js
  {dept:'eng', agent:'general', label:'เขียนโค้ด', job:(a,f)=>{
      [S.engA,S.engB,S.engC].forEach((st,i)=>workAt(a,st,'✎',i===2?'Write':'Edit',`${i===2?'Write':'Edit'} <code>${f.files[i]}</code>`,1.8,'Work',a=>{
        fx.screen(D.eng.screens)(a); fileTouch(f.files[i],'write',a);
        if(i===0) useGadget(a, f.fixing?'fix':'edit'); })); },
    report:f=>f.fixing?'แก้เทสต์ที่พังแล้ว':'แก้ 3 ไฟล์เรียบร้อย'},
```
ด้วย:
```js
  {dept:'eng', agent:'general', label:'เขียนโค้ด', job:(a,f)=>demoSplitWork(a,f),
    report:f=>f.fixing?'แก้เทสต์ที่พังแล้ว':'แก้ 3 ไฟล์เรียบร้อย'},
```
และเพิ่มฟังก์ชันนี้ต่อจาก `const STAGES = [ … ];`:
```js
// the coder splits into three with the copy robot; each body edits one file at its own desk at the same time,
// then the copies go back into the pocket and the real one carries the report to HQ
function demoSplitWork(a, f){
  const gate={type:'wait', dur:1e9, anim:'Idle'}; let left=3;
  const edit=(b, st, i)=>{
    workAt(b, st, '✎', i===2?'Write':'Edit', `${i===2?'Write':'Edit'} <code>${f.files[i]}</code>`, 2.4, 'Work', b=>{
      fx.screen(D.eng.screens)(b); fileTouch(f.files[i],'write',b); if(i===0) useGadget(b, f.fixing?'fix':'edit'); });
    call(b, ()=>{ if(--left===0) gate.dur=0; }); };
  go(a, S.engA);
  call(a, ()=>{ gadget(a,'🤖','หุ่นก๊อปปี้','แยกร่างช่วยเขียนโค้ด');
    [S.engB, S.engC].forEach((st,k)=>{ const c=splitFrom(a, k+2); edit(c, st, k+1); go(c, S.engA); call(c, ()=>mergeClone(c)); }); });
  edit(a, S.engA, 0);
  a.plan.push(gate);
}
```

- [ ] **Step 4: หุ่นก๊อปปี้มีความหมายเดียวคือแยกร่าง**

แทน `GADGETS.edit`:
```js
  edit:   [['✏️','ดินสอคอมพิวเตอร์','เขียนโค้ดให้เอง','computer-pencil'],['🤖','หุ่นก๊อปปี้','ก๊อปโค้ดแบบเดิมมาใช้','copy-robot']],
```
ด้วย:
```js
  edit:   [['✏️','ดินสอคอมพิวเตอร์','เขียนโค้ดให้เอง','computer-pencil']],
```
ลบรายการ `'copy-robot': a => { … },` (2 บรรทัดพร้อมคอมเมนต์ `// a copy of the coder works at the next desk`) ออกจาก `ACTIONS`
ตรวจ: `grep -n "copyOf\|'copy-robot': a" agent-office-doraemon.html` ต้องไม่มีผล

- [ ] **Step 5: รันให้ผ่าน**

โหลดหน้าใหม่แล้ว `await OFFICE.run()`
Expected: PASS ทุก check

- [ ] **Step 6: ดูใน DEMO จริง**

`navigate` ไป `http://localhost:8765/agent-office-doraemon.html` (ไม่มี flag; ถ้า feed จริงมี event ใหม่หน้าจะเป็น LIVE ให้ใช้ `?feed=live/none.jsonl` เพื่อบังคับ DEMO) ตั้ง `speed=4` ผ่าน javascript_tool แล้วรอจนถึงขั้นเขียนโค้ด screenshot ตอนมี 3 ร่างที่ engA/engB/engC และหลังรวมร่าง

- [ ] **Step 7: Commit**
```bash
git add agent-office-doraemon.html tests/office-checks.js
git commit -m "feat(demo): the coder splits into three copies for the coding stage"
```

---

### Task 6: ประตู `gag()` และกระเป๋าตื่นตระหนก

**Files:**
- Modify: `agent-office-doraemon.html` (`onEvent` ~1441: เปลี่ยนชื่อเป็น `handleEvent`; เพิ่มส่วน `// ───── gags ─────` ต่อจากส่วน copy robot)
- Modify: `tests/office-checks.js` (`T.reset` และ checks ใหม่)

**Interfaces:**
- Consumes: `SIM_T`, `paused` (Task 1), `castFor`, `LIVE.bound` (Task 3), `GADGET_CACHE`, `GADGETS.fix`, `spawn`, `arc`, `popOut`, `bubble`, `hold`
- Produces: `AGENT_MSG` (regex), `handleEvent(e) → false | undefined` (false = event ไม่ใช่ของ session ที่ตามอยู่/ไม่ใช่คำสั่งจริง), `onEvent(e)`, `afterEvent(e)`, `GAG_LAST`, `gag(key, cooldownSec, fn) → boolean`, `panic(a)`, `a.failStreak`

- [ ] **Step 1: เขียน checks ที่พัง**

ใน `tests/office-checks.js` แก้ `T.reset` เป็น (ใช้ `typeof` เพราะ `const` ระดับบนของหน้าไม่อยู่บน `window`):
```js
  T.reset = async () => { speed = 0; paused = false; goLive(); if(typeof GAG_LAST !== 'undefined') for(const k in GAG_LAST) delete GAG_LAST[k]; await T.advance(12); };
```
ต่อท้าย checks:
```js
  const logCount = s => [...$('log').children].filter(li => li.textContent.includes(s)).length;
  T.checks['panic: two failures in a row, then a 3-minute cooldown'] = async T => {
    T.prompt('build พัง'); const p0 = logCount('ตื่นตระหนก');
    const fail = () => T.ev('PostToolUseFailure', {tool_name: 'Bash', input: {command: 'npm run build'}});
    fail(); T.eq(logCount('ตื่นตระหนก'), p0, 'one failure is not a panic');
    fail(); T.eq(logCount('ตื่นตระหนก'), p0 + 1, 'the second failure in a row panics');
    await T.advance(4);
    T.ev('PostToolUse', {tool_name: 'Bash', input: {command: 'npm run build'}}); fail(); fail();
    T.eq(logCount('ตื่นตระหนก'), p0 + 1, 'cooldown holds');
    await T.advance(181); T.ev('PostToolUse', {tool_name: 'Bash'}); fail(); fail();
    T.eq(logCount('ตื่นตระหนก'), p0 + 2, 'panics again after the cooldown');
  };
  T.checks['panic: failures from different bodies do not add up'] = async T => {
    T.prompt('สองคนพัง'); const p0 = logCount('ตื่นตระหนก'); T.dispatch('general-purpose', 'แก้'); const id = T.start('general-purpose');
    T.ev('PostToolUseFailure', {tool_name: 'Bash'});
    T.ev('PostToolUseFailure', {agent_id: id, agent_type: 'general-purpose', tool_name: 'Bash'});
    T.eq(logCount('ตื่นตระหนก'), p0, 'one failure each is not a panic');
  };
  T.checks['panic: nothing is left on the floor afterwards'] = async T => {
    T.prompt('พังแล้วเก็บ'); await T.advance(2); const base = scene.children.length;
    T.ev('PostToolUseFailure', {tool_name: 'Bash'}); T.ev('PostToolUseFailure', {tool_name: 'Bash'});
    await T.advance(8); T.eq(scene.children.length, base, 'thrown gadgets cleaned up');
  };
  T.checks['gag: a paused office plays no gags'] = async T => {
    T.prompt('หยุด'); const p0 = logCount('ตื่นตระหนก'); paused = true;
    T.ev('PostToolUseFailure', {tool_name: 'Bash'}); T.ev('PostToolUseFailure', {tool_name: 'Bash'}); paused = false;
    T.eq(logCount('ตื่นตระหนก'), p0, 'no panic while paused');
  };
```

- [ ] **Step 2: รันให้เห็นว่าพัง**

รัน `await OFFICE.run('panic')`
Expected: `FAIL panic: two failures… — the second failure in a row panics: expected …`

- [ ] **Step 3: แยก `onEvent` เป็น `handleEvent` + `afterEvent`**

1. แทนบรรทัด `function onEvent(e){` ด้วย `function handleEvent(e){`
2. ใน `handleEvent` แทน:
```js
  if(name==='UserPromptSubmit' && /^\s*<(agent-message|task-notification|system-reminder|local-command|command-)/.test(e.prompt||'')) return;
```
ด้วย:
```js
  if(name==='UserPromptSubmit' && AGENT_MSG.test(e.prompt||'')) return false;
```
3. แทน `if(!(LIVE.stopped || e.ts-LIVE.lastAt>60)) return;` ด้วย `if(!(LIVE.stopped || e.ts-LIVE.lastAt>60)) return false;`
4. เพิ่มก่อน `function handleEvent(e){`:
```js
// subagent reports and task notifications also arrive as prompts; they are not the user asking for something new
const AGENT_MSG = /^\s*<(agent-message|task-notification|system-reminder|local-command|command-)/;
function onEvent(e){
  if(handleEvent(e)===false) return;
  afterEvent(e);
}
// cartoon moments layered on top of the state the event just set
function afterEvent(e){
  const name=e.hook_event_name, m=byName('main');
  const actor = e.agent_id ? (LIVE.bound[e.agent_id] || castFor(e.agent_type)) : m;
  if(name==='PostToolUse') actor.failStreak=0;
  if(name==='PostToolUseFailure' && (actor.failStreak=(actor.failStreak||0)+1)===2) gag('panic', 180, ()=>panic(actor));
}
```
(คอมเมนต์ `// subagent reports and task notifications…` เดิมใน `handleEvent` ลบทิ้งได้เพราะย้ายมาอยู่ที่ `AGENT_MSG`)

- [ ] **Step 4: เขียน `gag()` และ `panic()`**

เพิ่มต่อจากส่วน copy robot (หลัง `removeClone`):
```js
// ───────────── gags: cartoon moments tied to real events, each at most once per cooldown ─────────────
const GAG_LAST={};
function gag(key, cooldown, fn){
  if(paused) return false;
  if(key in GAG_LAST && SIM_T-GAG_LAST[key]<cooldown) return false;
  GAG_LAST[key]=SIM_T; fn(); return true;
}
// two failures in a row: dig through the pocket in a panic, throw out the wrong gadgets, then find the right one
const WRONG = ['ไม่ใช่อันนี้!','อันนี้ก็ไม่ใช่!'];
function panic(a){
  const pick=GADGETS.fix[Math.floor(Math.random()*GADGETS.fix.length)], above=()=>headPos(a).add(new THREE.Vector3(0,1.1,0));
  log(`${nameHTML(a)} ตื่นตระหนก ค้นกระเป๋า… เจอ<b>${pick[1]}</b>`);
  const finish=()=>{ play(a, a.act&&a.act.anim||'Idle'); gadget(a, ...pick); };
  if(REDUCED){ bubble(WRONG[0], above(), 1.2); hold(1, finish); return; }
  play(a,'Work',true);
  const ids=Object.keys(GADGET_CACHE).filter(id=>id!=='copy-robot' && id!==pick[3]), n=3+Math.floor(Math.random()*2);
  for(let k=0;k<n;k++) hold(k*.35, ()=>{
    const id=ids[Math.floor(Math.random()*ids.length)], back=fwd(a).multiplyScalar(-1);
    const side=new THREE.Vector3(back.z,0,-back.x).multiplyScalar((Math.random()-.5)*2);
    const from=headPos(a), to=a.g.position.clone().addScaledVector(back,1.6+Math.random()).add(side).setY(.15);
    spawn(id, from, 1.6).then(o=>{ if(!o) return; o.rotation.set(Math.random()*3, Math.random()*3, 0);
      arc(o, from, to, .6, 1.4, ()=>arc(o, to, to.clone().addScaledVector(back,.4), .25, .25, ()=>popOut(o,1.6,.3))); });
    bubble(WRONG[k%2], above(), .5);
  });
  hold(n*.35+.4, finish);
}
```

- [ ] **Step 5: รันให้ผ่าน**

โหลดหน้าใหม่แล้ว `await OFFICE.run()`
Expected: PASS ทุก check

- [ ] **Step 6: Commit**
```bash
git add agent-office-doraemon.html tests/office-checks.js
git commit -m "feat(office): gag gate with cooldowns, and the pocket panic on repeated failures"
```

---

### Task 7: ไทม์แมชชีนตอน git ย้อน

**Files:**
- Modify: `agent-office-doraemon.html` (`afterEvent`, ส่วน gags)
- Modify: `tests/office-checks.js`

**Interfaces:**
- Consumes: `gag`, `afterEvent` (Task 6), `PROP_OBJ['time-machine']` (โหลดจาก `PROPS`), `fadeObj` (Task 4)
- Produces: `GIT_TRAVEL` (regex), `restate(a, g, short, long)`, `timeMachine(a, cmd)`, `TM_SCALE`, `TM_LIFT`

- [ ] **Step 1: เขียน check ที่พัง**

ต่อท้าย checks:
```js
  T.checks['time machine: git restore rides once, then a one-minute cooldown'] = async T => {
    T.prompt('ย้อน'); await T.advance(2); const m = byName('main'), kids = m.g.children.length;
    T.ev('PreToolUse', {tool_name: 'Bash', input: {command: 'git status'}}); await T.advance(.3);
    T.eq(m.state.g, '◆', 'git status is not a time trip');
    T.ev('PreToolUse', {tool_name: 'Bash', input: {command: 'git restore src/a.ts'}}); await T.advance(.3);
    T.eq(m.state.g, '⏪', 'badge shows the time trip'); T.ok(m.g.children.length > kids, 'the machine is under main');
    await T.advance(3.5);
    T.eq(m.g.children.length, kids, 'the machine is gone'); T.eq(m.skin.holder.position.y, 0, 'main is back on the floor');
    T.ev('PreToolUse', {tool_name: 'Bash', input: {command: 'git checkout main'}}); await T.advance(.3);
    T.eq(m.state.g, '◆', 'cooldown blocks a second trip');
  };
```

- [ ] **Step 2: รันให้เห็นว่าพัง**

รัน `await OFFICE.run('time')`
Expected: `FAIL time machine… — badge shows the time trip: expected "⏪", got "◆"`

- [ ] **Step 3: เขียน `restate` และ `timeMachine`**

เพิ่มในส่วน gags:
```js
// change what an agent is shown doing, including the work step it is about to start
function restate(a, g, short, long){
  const w=[a.act, ...a.plan].filter(s=>s && s.type==='work').pop(); if(w) Object.assign(w, {g, short, long});
  setState(a, g, short, long);
}
// git going back in time: the Time Machine rises under the agent, a time tunnel spins, and it sinks away again
const GIT_TRAVEL = /\bgit (checkout|restore|revert|reset|stash pop)\b/;
const TM_SCALE = .8, TM_LIFT = .45;
function timeMachine(a, cmd){
  const c=esc(String(cmd).slice(0,50));
  restate(a,'⏪','ย้อนเวลา',`ย้อนเวลา <code>${c}</code>`); log(`${nameHTML(a)} ขึ้นไทม์แมชชีน ⏪ <code>${c}</code>`);
  const src=PROP_OBJ['time-machine'] && PROP_OBJ['time-machine'][0]; if(!src) return;
  const tm=src.clone(true); tm.scale.setScalar(TM_SCALE); a.g.add(tm);
  const lift=v=>Object.values(a.skins).forEach(s=>s.holder.position.y=v);
  if(REDUCED){ fadeObj(tm,0,1,.3); lift(TM_LIFT); hold(2, ()=>{ lift(0); fadeObj(tm,1,0,.3,()=>a.g.remove(tm)); }); return; }
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.1,.06,8,40), new THREE.MeshBasicMaterial({color:toColor('oklch(0.8 0.12 300)'), transparent:true, opacity:.6, depthWrite:false}));
  ring.rotation.x=Math.PI/2; ring.position.y=.9; ring.visible=false; a.g.add(ring);
  tm.position.y=-.6;
  tween(.5, k=>{ tm.position.y=-.6*(1-k); lift(TM_LIFT*k); }, ()=>{ ring.visible=true;
    tween(1.5, (k,t)=>{ ring.rotation.z=t*6; ring.scale.setScalar(1+.25*Math.sin(t*5)); }, ()=>{
      a.g.remove(ring); ring.geometry.dispose(); ring.material.dispose();
      tween(.5, k=>{ tm.position.y=-.6*k; lift(TM_LIFT*(1-k)); }, ()=>a.g.remove(tm)); }); });
}
```
ใน `afterEvent` เพิ่มบรรทัดท้าย:
```js
  const input=e.input||{};
  if(name==='PreToolUse' && e.tool_name==='Bash' && GIT_TRAVEL.test(input.command||'')) gag('timemachine', 60, ()=>timeMachine(actor, input.command));
```

- [ ] **Step 4: รันให้ผ่าน**

โหลดหน้าใหม่แล้ว `await OFFICE.run()`
Expected: PASS ทุก check

- [ ] **Step 5: ตรวจด้วยตา และจูนขนาด**

ใน `?test=1`: โหลด checks, `await OFFICE.reset(); speed=1; OFFICE.prompt('ย้อน'); setTimeout(()=>OFFICE.ev('PreToolUse',{tool_name:'Bash',input:{command:'git restore a'}}),2500)` แล้ว screenshot ระหว่างเล่น ถ้าเครื่องใหญ่/เล็กเกินหรือเท้าจมเครื่อง ปรับ `TM_SCALE` / `TM_LIFT`

- [ ] **Step 6: Commit**
```bash
git add agent-office-doraemon.html tests/office-checks.js
git commit -m "feat(office): the Time Machine rides on git checkout/restore/revert/reset"
```

---

### Task 8: ปาร์ตี้โดรายากิ

**Files:**
- Modify: `agent-office-doraemon.html` (`onEvent`, `afterEvent`, `goLive`, ส่วน gags)
- Modify: `tests/office-checks.js`

**Interfaces:**
- Consumes: `afterEvent`, `onEvent`, `AGENT_MSG` (Task 6), `busyMove` (Task 3), `eat`, `spawn`, `popIn`, `popOut`, `LOUNGE`
- Produces: `PARTY: null | {crew, snacks, seated, t, fed}`, `party(names)`, `feast(P, seats)`, `endParty()`, `PARTY_SEATS(n)`

- [ ] **Step 1: เขียน checks ที่พัง**

ต่อท้าย checks:
```js
  const bigTask = T => { T.prompt('งานใหญ่');
    return [['general-purpose'], ['general-purpose'], ['Explore'], ['Plan']].map(([t]) => { T.dispatch(t, 'งาน'); return [T.start(t), t]; }); };
  T.checks['party: four subagents end with dorayaki for the real characters'] = async T => {
    const base = scene.children.length, jobs = bigTask(T);
    await T.advance(3); jobs.forEach(([id, t]) => T.stop(id, t)); T.ev('Stop');
    T.ok(PARTY, 'party started');
    T.eq(PARTY.crew.map(p => p.name).sort().join(), 'Explore,Plan,general,main', 'real characters and main, no clones');
    await T.advance(30); T.ok(!PARTY, 'party ended on its own');
    await T.advance(12); T.eq(scene.children.length, base, 'no dorayaki left');
  };
  T.checks['party: a new prompt cancels it at once'] = async T => {
    const jobs = bigTask(T); await T.advance(3); jobs.forEach(([id, t]) => T.stop(id, t)); T.ev('Stop');
    await T.advance(2); T.prompt('ด่วน');
    T.ok(!PARTY, 'cancelled'); T.eq(byName('main').liveDept, 'hq', 'main is back at work');
  };
  T.checks['party: two subagents is not a party'] = async T => {
    T.prompt('งานเล็ก'); const a = [T.dispatch('general-purpose', '1'), T.start('general-purpose')][1];
    const b = [T.dispatch('Explore', '2'), T.start('Explore')][1];
    T.stop(a, 'general-purpose'); T.stop(b, 'Explore'); T.ev('Stop'); T.ok(!PARTY, 'no party');
  };
```

- [ ] **Step 2: รันให้เห็นว่าพัง**

รัน `await OFFICE.run('party')`
Expected: `FAIL party… — PARTY is not defined`

- [ ] **Step 3: เขียนปาร์ตี้**

เพิ่มในส่วน gags:
```js
// a big job (three or more subagents) ends with everyone who helped eating dorayaki round the chabudai
let PARTY=null;
const PARTY_SEATS = n => [...Array(n)].map((_,k)=>{ const ang=k/n*Math.PI*2, x=Math.sin(ang)*1.35, z=Math.cos(ang)*1.35;
  return {pos:new THREE.Vector3(LOUNGE.cx+x,0,LOUNGE.cz+z), face:Math.atan2(-x,-z), room:'lounge'}; });
function party(names){
  const m=byName('main'), crew=[m, ...[...new Set(names)].map(byName).filter(p=>p && p!==m)], seats=PARTY_SEATS(crew.length);
  const P=PARTY={crew, snacks:[], seated:0, t:0, fed:false};
  log(`🥞 ปาร์ตี้โดรายากิ · ${crew.map(nameHTML).join(' ')}`);
  crew.forEach((p,k)=>{
    if(p===m) p.plan=p.plan.filter(s=>!(s.type==='go' && s.st===S.hqDesk));   // main hands in the answer first
    else { p.plan=[]; if(!busyMove(p)) p.act=null; }
    go(p, seats[k]); call(p, ()=>{ if(PARTY!==P) return; play(p,'Sit'); setState(p,'🥞','ปาร์ตี้','ปาร์ตี้โดรายากิ'); P.seated++; });
  });
  fxs.push(dt=>{ if(PARTY!==P) return false; P.t+=dt;
    if(P.seated===crew.length || P.t>14){ P.fed=true; feast(P, seats); }
    return !P.fed; });
}
function feast(P, seats){
  bubble('อิทาดาคิมัส!', new THREE.Vector3(LOUNGE.cx,2.6,LOUNGE.cz), 1.6);
  P.crew.forEach((p,k)=>{ const at=new THREE.Vector3(LOUNGE.cx,.45,LOUNGE.cz).lerp(seats[k].pos.clone().setY(.45),.45);
    spawn('dorayaki', at, .01).then(o=>{ if(!o) return; if(PARTY!==P){ scene.remove(o); return; } P.snacks.push(o); popIn(o,1.6); }); });
  hold(1.2, ()=>{ if(PARTY!==P) return; P.snacks.forEach(o=>popOut(o,1.6)); P.snacks=[]; P.crew.forEach(p=>eat(p,'dorayaki')); });
  hold(4.5, ()=>{ if(PARTY===P) endParty(); });
}
function endParty(){
  const P=PARTY; if(!P) return; PARTY=null; P.snacks.forEach(o=>scene.remove(o));
  P.crew.forEach(p=>{ p.plan=[]; if(!busyMove(p)) p.act=null;
    if(p.name==='main'){ setState(p,'z','ว่าง','รองานถัดไป'); go(p,S.hqDesk); call(p,()=>play(p,'Idle')); }
    else { setState(p,'z','พัก','พักที่ห้องนั่งเล่น'); go(p,p.home); call(p,()=>play(p,'Sit')); } });
}
```

- [ ] **Step 4: เริ่มและยกเลิกปาร์ตี้จาก event**

แทน `onEvent` ด้วย:
```js
function onEvent(e){
  const name=e.hook_event_name, real=!(name==='UserPromptSubmit' && AGENT_MSG.test(e.prompt||''));
  // live work always wins over a party: clear it before the event plans anyone's next move
  if(real && PARTY && (name==='UserPromptSubmit' || (name==='PreToolUse' && (!LIVE.session || e.session_id===LIVE.session)))) endParty();
  if(handleEvent(e)===false) return;
  afterEvent(e);
}
```
ใน `afterEvent` เพิ่มบรรทัดท้าย:
```js
  if(name==='Stop' && !e.agent_id && feat){ const subs=feat.todo.filter(x=>x.key && x.key.startsWith('sub:'));
    if(subs.length>=3) party(subs.map(x=>String(x.who||'').replace(/[②③]/g,''))); }
```
ใน `goLive` เพิ่ม `endParty();` ต่อจาก `resetCrew();`

- [ ] **Step 5: รันให้ผ่าน**

โหลดหน้าใหม่แล้ว `await OFFICE.run()`
Expected: PASS ทุก check

- [ ] **Step 6: ตรวจด้วยตา**

ใน `?test=1` เล่น `bigTask` ด้วย `speed=1` (คัดลอกขั้นจาก check แรก) แล้ว screenshot ตอนทุกคนนั่งรอบโต๊ะ ตรวจว่าไม่มีใครนั่งทับเฟอร์นิเจอร์ ถ้าทับ ปรับรัศมี `1.35` ใน `PARTY_SEATS`

- [ ] **Step 7: Commit**
```bash
git add agent-office-doraemon.html tests/office-checks.js
git commit -m "feat(office): dorayaki party after a task with three or more subagents"
```

---

### Task 9: กระจกพลิกโลก (worktree)

**Files:**
- Modify: `tools/blender/doraemon_gadgets.py`
- Create: `models/gadgets/mirror-world.glb` (export จาก Blender)
- Modify: `agent-office-doraemon.html` (`liveDo`, dispatch ใน `handleEvent`, `finishSub`, `resetCrew`, `drawBadge`, `boot` warm cache, ส่วน gags)
- Modify: `tests/office-checks.js`

**Interfaces:**
- Consumes: `input.isolation` จาก hook (Task 2), `fadeObj` (Task 4), `a.jobs`/`finishSub` (Task 3)
- Produces: `a.mirrorWant: boolean`, `a.mirror: null | {obj, out, inside}`, `enterMirror(a)` (async), `exitMirror(a)`, `dropMirror(a)`, `fallbackMirror()`, `MIRROR_SCALE`

- [ ] **Step 1: เขียน check ที่พัง**

ต่อท้าย checks:
```js
  T.checks['mirror: a worktree agent works inside the mirror and steps out'] = async T => {
    const base = scene.children.length;
    T.prompt('worktree'); T.dispatch('general-purpose', 'ทำใน worktree', {isolation: 'worktree'}); const id = T.start('general-purpose');
    await T.advance(14); const g = byName('general');
    T.ok(g.mirror && g.mirror.obj, 'a mirror stands at the desk'); T.eq(g.skin.holder.scale.x, -1, 'flipped inside the mirror');
    T.ok(g.badgeText.startsWith('🪞'), 'badge marks the mirror world');
    const at = g.g.position.clone(); T.tool(id, 'general-purpose', 'Read', {file_path: '/proj/b.ts'}); await T.advance(3);
    T.ok(g.g.position.distanceTo(at) < .01, 'stays in the mirror instead of walking to the library');
    T.stop(id, 'general-purpose'); await T.advance(15);
    T.ok(!g.mirror, 'out of the mirror'); T.eq(g.skin.holder.scale.x, 1, 'not flipped');
    T.ev('Stop'); await T.advance(10); T.eq(scene.children.length, base, 'mirror removed');
  };
  T.checks['mirror: a reset drops the mirror at once'] = async T => {
    T.prompt('worktree'); T.dispatch('general-purpose', 'wt', {isolation: 'worktree'}); T.start('general-purpose');
    await T.advance(14); T.prompt('ใหม่'); const g = byName('general');
    T.ok(!g.mirror, 'mirror gone'); T.eq(g.skin.holder.scale.x, 1, 'not flipped');
  };
```

- [ ] **Step 2: รันให้เห็นว่าพัง**

รัน `await OFFICE.run('mirror')`
Expected: `FAIL mirror… — a mirror stands at the desk`

- [ ] **Step 3: โมเดลกระจกใน Blender**

ใน `tools/blender/doraemon_gadgets.py` เพิ่มต่อจาก `camping_balloon()` (ก่อน `def render`):
```python
@gadget
def mirror_world():         # กระจกพลิกโลก
    pink = m('e86a8a', .45)
    box((.3, .03, .44), (0, 0, .26), pink, bevel=.03)                               # frame
    g = box((.25, .01, .38), (0, -.016, .26), m('dfe6ee', .1, .9), bevel=0)         # the glass; the page swaps it for a see-through pane
    g.name = 'Glass'
    for x in (-.12, .12): box((.03, .1, .04), (x, 0, .02), pink, bevel=.01)          # two feet
    sph(.02, (0, -.02, .49), YEL())                                                  # crest
```
Run: `/Applications/Blender.app/Contents/MacOS/Blender -b --python tools/blender/doraemon_gadgets.py -- --preview mirror-world`
Expected: พิมพ์ `EXPORTED mirror-world … KB` และมีไฟล์ `models/gadgets/mirror-world.glb` กับ `tools/blender/preview/gadget_mirror-world.png` เปิด png ดูด้วย Read ว่าเป็นกระจกตั้งพื้นกรอบชมพู

- [ ] **Step 4: เขียนส่วนกระจกในหน้าเว็บ**

เพิ่มในส่วน gags:
```js
// a subagent in its own git worktree walks into the Mirror World (กระจกพลิกโลก) and works in there, flipped,
// until all its jobs are done
const MIRROR_SCALE = 4.4;
function mirrorGlass(o){ o.traverse(x=>{ if(x.isMesh && /Glass/.test(x.name)){
  x.material=new THREE.MeshLambertMaterial({color:toColor('oklch(0.9 0.02 240)'), transparent:true, opacity:.45, depthWrite:false}); x.renderOrder=2; } }); }
function fallbackMirror(){
  const g=new THREE.Group(), frame=solid('oklch(0.65 0.15 10)');
  [[0,2.15,1.3,.12],[0,.05,1.3,.12],[-.6,1.1,.12,2.2],[.6,1.1,.12,2.2]].forEach(([x,y,w,h])=>mesh(new THREE.BoxGeometry(w,h,.12), frame, x,y,0, g));
  mesh(new THREE.PlaneGeometry(1.1,2), new THREE.MeshBasicMaterial(), 0,1.1,.07, g).name='Glass';
  return g;
}
const flipBody = (a, v) => Object.values(a.skins).forEach(s=>s.holder.scale.x=v);
async function enterMirror(a){
  a.mirrorWant=false;
  const f=fwd(a), at=a.g.position.clone().setY(0).addScaledVector(f,1.1), M=a.mirror={obj:null, out:a.g.position.clone(), inside:at.clone().addScaledVector(f,.4)};
  drawBadge(a);
  const src=await gadgetModel('mirror-world'); if(a.mirror!==M) return;   // left again while the model loaded
  const o=src ? src.clone(true) : fallbackMirror(), s=src ? MIRROR_SCALE : 1; mirrorGlass(o);
  o.position.copy(at); o.rotation.y=Math.atan2(-f.x,-f.z); scene.add(o); M.obj=o;   // the glass (+z) faces the agent
  const inside=()=>{ a.g.position.copy(M.inside); a.g.rotation.y=Math.atan2(-f.x,-f.z); flipBody(a,-1); };
  log(`${nameHTML(a)} เดินเข้ากระจกพลิกโลก 🪞 (worktree)`);
  if(REDUCED){ fadeObj(o,0,1,.3); inside(); return; }
  o.scale.setScalar(.001); popIn(o, s);
  hold(.4, ()=>{ if(a.mirror!==M) return; play(a,'Walk'); const from=a.g.position.clone();
    tween(.9, k=>a.g.position.lerpVectors(from, M.inside, k), ()=>{ if(a.mirror!==M) return; inside(); play(a, a.act&&a.act.anim||'Work'); }); });
}
function exitMirror(a){
  const M=a.mirror; a.mirrorWant=false; if(!M) return; a.mirror=null; flipBody(a,1); drawBadge(a);
  a.plan=[]; a.act={type:'wait', dur:REDUCED?.1:1.3, pin:true}; a.t=0;   // finish stepping out before anything else
  if(REDUCED){ a.g.position.copy(M.out); if(M.obj) fadeObj(M.obj,1,0,.3,()=>scene.remove(M.obj)); return; }
  play(a,'Walk'); const from=a.g.position.clone();
  tween(.9, k=>a.g.position.lerpVectors(from, M.out, k), ()=>{ play(a,'Idle'); if(M.obj) popOut(M.obj, M.obj.scale.x); });
}
function dropMirror(a){   // instantly, for resets
  a.mirrorWant=false; const M=a.mirror; if(!M) return; a.mirror=null; flipBody(a,1); if(M.obj) scene.remove(M.obj); drawBadge(a);
}
```

- [ ] **Step 5: ต่อกระจกเข้ากับงาน**

1. ใน dispatch ของ `handleEvent` เพิ่มก่อนบรรทัด `if(first){ setState(a,'▤','รับงาน'…`:
```js
    if(input.isolation==='worktree') a.mirrorWant=true;
```
2. ใน `liveDo` เพิ่มบรรทัดแรกของฟังก์ชัน:
```js
  if(a.mirror){ setState(a,g,short,long); return; }      // working inside the mirror world: stay put
```
และแทน:
```js
  go(a, st);
  a.plan.push({type:'work', st, g, short, long, dur:1e9, anim:'Work', fx: arriving && GADGET_FOR[dept] ? (x=>useGadget(x, GADGET_FOR[dept])) : null});
```
ด้วย:
```js
  go(a, st);
  if(a.mirrorWant) call(a, ()=>enterMirror(a));
  a.plan.push({type:'work', st, g, short, long, dur:1e9, anim:'Work', fx: arriving && GADGET_FOR[dept] ? (x=>useGadget(x, GADGET_FOR[dept])) : null});
```
3. ใน `finishSub` แทน `LIVE.busy[a.name]=false;` ด้วย:
```js
  LIVE.busy[a.name]=false;
  if(a.mirror || a.mirrorWant) exitMirror(a);
```
4. ใน `resetCrew` เพิ่ม `agents.forEach(dropMirror);` ก่อน `agents.forEach(a=>a.jobs.clear());`
5. ใน `drawBadge` แทน `` const txt=`${a.name}${more}  `` ด้วย `` const txt=`${a.mirror?'🪞 ':''}${a.name}${more}  `` (ส่วนที่เหลือของบรรทัดคงเดิม)
6. ใน `boot` แทน `gadgetModel('copy-robot');` ด้วย `gadgetModel('copy-robot'); gadgetModel('mirror-world');`

- [ ] **Step 6: รันให้ผ่าน**

โหลดหน้าใหม่แล้ว `await OFFICE.run()`
Expected: PASS ทุก check

- [ ] **Step 7: ตรวจด้วยตา**

ใน `?test=1` เล่น worktree agent ด้วย `speed=1` แล้ว `computer {action:"zoom"}` ที่กระจก: เห็นตัวละครอยู่หลังแผ่นกระจกโปร่ง หันออก และป้ายข้อความไม่กลับด้าน ถ้ากระจกใหญ่/เล็กเกินตัว ปรับ `MIRROR_SCALE`

- [ ] **Step 8: Commit**
```bash
git add tools/blender/doraemon_gadgets.py models/gadgets/mirror-world.glb agent-office-doraemon.html tests/office-checks.js
git commit -m "feat(office): worktree subagents work inside the Mirror World"
```
(`models/.gitignore` กัน `.glb` ไว้ ถ้า `git add` ไฟล์ glb ไม่ขึ้น ให้คงไว้แบบนั้น ไฟล์สร้างใหม่ได้จากสคริปต์ Blender)

---

### Task 10: รออนุมัติ และย่อความจำ (ฝั่งหน้าเว็บ)

**Files:**
- Modify: `agent-office-doraemon.html` (CSS `:root` ~10–30, `drawBadge`, `onEvent`, `afterEvent`, `goLive`, ส่วน gags)
- Modify: `tests/office-checks.js`

**Interfaces:**
- Consumes: event `Notification` (`notification_type`, `message`) และ `PreCompact` (`trigger`) จาก hook (Task 2), `gag`, `eat`, `arc`, `busyMove`
- Produces: `WAITING: null | {state, title, bell, sign}`, `isPermission(e) → boolean`, `startWait()`, `endWait()`, `WAIT_ENDS` (regex), `compactMemory(trigger)`, CSS `--wait`, badge tone `'wait'`

- [ ] **Step 1: เขียน checks ที่พัง**

ต่อท้าย checks:
```js
  T.checks['wait: a permission prompt rings the bell until the next tool runs'] = async T => {
    T.prompt('ขออนุญาต'); const m = byName('main'), title = document.title;
    T.ev('Notification', {notification_type: 'idle_prompt', message: 'Claude is waiting for your input'}); T.ok(!WAITING, 'an idle prompt is ignored');
    T.ev('Notification', {notification_type: 'permission_prompt', message: 'Claude needs your permission to use Bash'});
    T.ok(WAITING, 'waiting'); T.eq(m.state.short, 'รอคุณ', 'badge says waiting for you');
    T.eq(m.state.tone, 'wait', 'wait tone'); T.ok(document.title.startsWith('🔔'), 'tab title rings');
    await T.advance(2); T.ev('PostToolUse', {tool_name: 'Bash', input: {command: 'ls'}});
    T.ok(!WAITING, 'answered'); T.eq(document.title, title, 'title restored'); T.ok(m.state.short !== 'รอคุณ', 'badge restored');
  };
  T.checks['wait: a notification without a type counts if it mentions permission'] = async T => {
    T.prompt('ขออนุญาต'); T.ev('Notification', {message: 'Claude needs your permission to use Edit'});
    T.ok(WAITING, 'waiting'); T.prompt('ตอบแล้ว'); T.ok(!WAITING, 'a new prompt ends it');
  };
  T.checks['compact: PreCompact feeds memory bread, at most every 30 s'] = async T => {
    T.prompt('ยาว'); const n0 = logCount('ย่อความจำ (');
    T.ev('PreCompact', {trigger: 'auto'}); T.eq(logCount('ย่อความจำ ('), n0 + 1, 'logged');
    T.ok($('log').firstChild.textContent.includes('(auto)'), 'says auto');
    T.ev('PreCompact', {trigger: 'manual'}); T.eq(logCount('ย่อความจำ ('), n0 + 1, 'cooldown');
    await T.advance(31); T.ev('PreCompact', {trigger: 'manual'}); T.eq(logCount('ย่อความจำ ('), n0 + 2, 'again after 30 s');
    T.ok($('log').firstChild.textContent.includes('(manual)'), 'says manual');
  };
```

- [ ] **Step 2: รันให้เห็นว่าพัง**

รัน `await OFFICE.run('wait')`
Expected: `FAIL wait… — WAITING is not defined`

- [ ] **Step 3: tone `wait` บนป้าย**

ใน CSS `:root` ต่อจากบรรทัด `--bad: …;` เพิ่ม:
```css
  --wait: oklch(0.78 0.15 85);
```
ใน `drawBadge` แทน:
```js
  g.lineWidth=3; g.strokeStyle = st.tone==='bad'?cssHex('--bad'):st.tone==='ok'?cssHex('--ok'):cssHex(D[a.dept].col); g.stroke();
```
ด้วย:
```js
  g.lineWidth=3; g.strokeStyle = st.tone==='bad'?cssHex('--bad'):st.tone==='ok'?cssHex('--ok'):st.tone==='wait'?cssHex('--wait'):cssHex(D[a.dept].col); g.stroke();
```

- [ ] **Step 4: เขียนรออนุมัติและย่อความจำ**

เพิ่มในส่วน gags:
```js
// waiting for the user to approve a tool: Doraemon turns to the camera with a ringing bell until the next event
let WAITING=null;
const WAIT_ENDS = /^(PreToolUse|PostToolUse|PostToolUseFailure|UserPromptSubmit|Stop)$/;
const isPermission = e => e.notification_type ? e.notification_type==='permission_prompt' : /permission/i.test(e.message||'');
function startWait(){
  if(WAITING) return; const m=byName('main');
  const W=WAITING={state:{...m.state}, title:document.title};
  m.g.rotation.y=Math.atan2(camera.position.x-m.g.position.x, camera.position.z-m.g.position.z);
  setState(m,'!','รอคุณ','รอคุณอนุมัติ','wait');
  W.bell=makeSprite((g,w,h)=>{ g.font='64px serif'; g.textAlign='center'; g.textBaseline='middle'; g.fillText('🔔',w/2,h/2+4); }, 96, 96, .7);
  W.bell.position.set(.75,1.7,0); m.g.add(W.bell); label(W.bell, 1.8);
  const txt='🔔 รอคุณอนุมัติ';
  W.sign=makeSprite((g,w,h)=>{ g.fillStyle='#fffbea'; g.beginPath(); g.roundRect(3,3,w-6,h-6,18); g.fill(); g.lineWidth=5; g.strokeStyle=cssHex('--wait'); g.stroke();
    g.fillStyle=cssHex('--ink'); g.font='600 32px "IBM Plex Sans Thai"'; g.textBaseline='middle'; g.fillText(txt,20,h/2+1); }, 32*txt.length*.62+50, 60, .7);
  W.sign.position.set(0,3.05,0); m.g.add(W.sign); label(W.sign, 2);
  document.title='🔔 '+W.title; log(`${nameHTML(m)} 🔔 รอคุณอนุมัติ`);
  let t=0; fxs.push(dt=>{ if(WAITING!==W) return false; t+=dt; if(!REDUCED) W.bell.material.rotation=Math.sin(t*18)*.35; return true; });
}
function endWait(){
  const W=WAITING; if(!W) return; WAITING=null; const m=byName('main');
  [W.bell, W.sign].forEach(s=>{ m.g.remove(s); s.material.map.dispose(); s.material.dispose(); });
  document.title=W.title; setState(m, W.state.g, W.state.short, W.state.long, W.state.tone);
}
// the conversation is being compacted: the board's pages fly into Memory Bread and Doraemon eats it
function compactMemory(trigger){
  const m=byName('main'); log(`${nameHTML(m)} ย่อความจำ (${trigger==='manual'?'manual':'auto'})`);
  m.plan=[]; if(!busyMove(m)) m.act=null;
  go(m, S.hqBoard);
  call(m, ()=>{ setState(m,'🍞','ย่อความจำ','ย่อความจำลงขนมปังช่วยจำ');
    const at=headPos(m).addScaledVector(fwd(m),.6);
    if(!REDUCED) for(let k=0;k<5;k++) hold(k*.2, ()=>{
      const p=new THREE.Mesh(new THREE.PlaneGeometry(.42,.3), new THREE.MeshLambertMaterial({color:0xfbf8ef, side:THREE.DoubleSide}));
      const from=D.hq.board.position.clone().add(new THREE.Vector3((Math.random()-.5)*3,(Math.random()-.5)*1.5,.3)); p.position.copy(from); scene.add(p);
      arc(p, from, at, .7, .8, ()=>{ scene.remove(p); p.geometry.dispose(); p.material.dispose(); }); });
    hold(REDUCED?0:1.6, ()=>eat(m,'memory-bread', ()=>bubble('ย่อความจำแล้ว!', headPos(m).add(new THREE.Vector3(0,1.4,0)), 1.4))); });
  wait(m, 3.5, 'Idle');
  call(m, ()=>setState(m,'◆','ทำงานต่อ','ทำงานต่อหลังย่อความจำ')); go(m, S.hqDesk);
}
```

- [ ] **Step 5: ต่อเข้ากับ event**

แทน `onEvent` (จาก Task 8) ด้วย:
```js
function onEvent(e){
  const name=e.hook_event_name, real=!(name==='UserPromptSubmit' && AGENT_MSG.test(e.prompt||''));
  const ours = name==='UserPromptSubmit' || !LIVE.session || e.session_id===LIVE.session;
  // clear the waiting bell and any party before the event plans anyone's next move
  if(real && ours && WAITING && WAIT_ENDS.test(name)) endWait();
  if(real && PARTY && (name==='UserPromptSubmit' || (name==='PreToolUse' && ours))) endParty();
  if(handleEvent(e)===false) return;
  afterEvent(e);
}
```
ใน `afterEvent` เพิ่มบรรทัดท้าย:
```js
  if(name==='Notification' && isPermission(e)) startWait();
  if(name==='PreCompact') gag('compact', 30, ()=>compactMemory(e.trigger));
```
ใน `goLive` เพิ่ม `endWait();` ต่อจาก `endParty();`

- [ ] **Step 6: รันให้ผ่าน**

โหลดหน้าใหม่แล้ว `await OFFICE.run()`
Expected: PASS ทุก check

- [ ] **Step 7: Commit**
```bash
git add agent-office-doraemon.html tests/office-checks.js
git commit -m "feat(office): bell while waiting for approval, memory bread on compaction"
```

---

### Task 11: Feed ปลอม, ลงทะเบียน hook และตรวจครบวงจร

**Files:**
- Create: `tools/fake-events.py`
- Modify (หลังขออนุญาต): `~/.claude/settings.json`

**Interfaces:**
- Consumes: `?feed=` จาก Task 1, field ใหม่จาก Task 2, ทุกมุกจาก Task 4–10
- Produces: `python3 tools/fake-events.py <scenario>` เขียนลง `live/fake.jsonl`

- [ ] **Step 1: เขียน `tools/fake-events.py`**

```python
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
    n = next(ids); use, aid = "use%d" % n, "ag%d" % n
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
    "mirror": lambda: prompt("ทำใน worktree") + crew(("general-purpose", "แยก worktree", [EDIT, READ], {"isolation": "worktree"})) + stop(),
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
```
Run: `python3 tools/fake-events.py nope`
Expected: exit 1 พร้อมรายชื่อ scenarios ทั้ง 9

- [ ] **Step 2: ลงทะเบียน `Notification` และ `PreCompact` (ต้องขออนุญาต)**

1. อ่าน `~/.claude/settings.json` หา entry ใน `hooks.Stop` ที่ `command` มี `office-hook.py`
2. เตรียม diff: เพิ่ม `hooks.Notification` และ `hooks.PreCompact` เป็น entry รูปแบบเดียวกันทุกตัวอักษร (ไม่มี `matcher`) ชี้ไปคำสั่งเดียวกัน
3. แสดง diff ให้ผู้ใช้ในแชต แล้ว **หยุดรอคำตอบ** ห้ามแก้ไฟล์ก่อนผู้ใช้ตอบตกลง
4. เมื่อได้รับอนุญาต แก้ด้วย Edit แล้วตรวจว่า JSON ยังถูกต้อง: `python3 -c "import json,os; json.load(open(os.path.expanduser('~/.claude/settings.json'))); print('ok')"`
5. ถ้าผู้ใช้ไม่อนุญาต: ข้ามขั้นนี้ และรายงานว่า D ทำงานได้ใน feed ปลอมเท่านั้นจนกว่าจะลงทะเบียน hook

- [ ] **Step 3: ตรวจครบวงจรด้วย feed ปลอม**

สำหรับแต่ละ scenario (`clones3 clones8 explore2 panic timemachine party mirror permission compact`):
1. `navigate` ไป `http://localhost:8765/agent-office-doraemon.html?feed=live/fake.jsonl` รอจนป้าย mode เป็น LIVE (`find "LIVE"`)
2. `javascript_tool`: `scene.children.length` จดเป็น base
3. รัน `python3 tools/fake-events.py <scenario>` (Bash)
4. ระหว่างเล่น screenshot อย่างน้อย 1 ภาพในจังหวะของมุก
5. รอ 20 วิหลังจบ แล้วตรวจ `agents.length===6` และ `scene.children.length===base` ผ่าน `javascript_tool`
6. `read_console_messages {onlyErrors:true}` ต้องว่าง

- [ ] **Step 4: ตรวจโหมด reduced motion**

ทำ Step 3 ซ้ำกับ `clones3`, `panic`, `mirror` โดยใช้ `?feed=live/fake.jsonl&reduced=1`: ต้องไม่เห็นการโยน/ควัน/วงแหวน มีแค่ fade และตรวจ `agents.length`/`scene.children.length` เหมือนเดิม
แล้วรัน in-page checks ทั้งชุดด้วย `?test=1&reduced=1` → PASS ทุก check

- [ ] **Step 5: รัน test ทั้งหมดครั้งสุดท้าย**

- `python3 -m unittest discover -s tests -p 'test_office_hook.py' -v` → OK
- `?test=1` → `await OFFICE.run()` → PASS ทุก check
- ลบ `live/fake.jsonl` ที่ทดสอบทิ้ง: `rm live/fake.jsonl`

- [ ] **Step 6: Commit**
```bash
git add tools/fake-events.py
git commit -m "test: scripted fake sessions for watching the gadget gags end to end"
```
