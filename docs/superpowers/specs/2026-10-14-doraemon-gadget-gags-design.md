# Doraemon Office: ลูกเล่นของวิเศษ (Gadget Gags)

วันที่: 2026-10-14
ไฟล์หลัก: `agent-office-doraemon.html`, `tools/office-hook.py`, `tools/blender/doraemon_gadgets.py`, `~/.claude/settings.json`

## เป้าหมาย

เพิ่มลูกเล่นแบบในการ์ตูนโดราเอมอนที่ผูกกับเหตุการณ์จริงของ Claude Code ทุกมุกต้อง:
- เกิดจาก event จริงเท่านั้น (PRODUCT.md หลักข้อ 2 "เคลื่อนไหวเมื่อมีความหมาย")
- ช่วยให้อ่านสถานะออกง่ายขึ้นหรืออย่างน้อยไม่ทำให้อ่านยากขึ้น (หลักข้อ 1, 3)
- เงียบเมื่อว่าง, ไม่ซ้ำถี่, เคารพ `prefers-reduced-motion` (หลักข้อ 4 และ Accessibility)

ทำเป็น 4 ระยะตามลำดับ: **A → B → C → D** (A เป็นฐานของ B3 และ C)

## สิ่งที่ผู้ใช้ตัดสินใจแล้ว

- เอาทั้ง A, B, C, D
- แยกร่างได้สูงสุด 3 ร่างต่อตัวละคร (ตัวจริง + โคลน 2) เกินนั้นรวมไว้ในร่างสุดท้ายพร้อมตัวนับ ×N
- เลิกระบบยืมตัวละครอื่นเมื่อตัวที่ต้องการไม่ว่าง (ใช้โคลนแทนเสมอ)
- โหมด DEMO แสดงการแยกร่างด้วย
- การแก้ `~/.claude/settings.json` ต้องแสดง diff และขออนุญาตก่อนลงมือ

---

## ส่วนกลาง: ประตูกันมุกซ้ำ `gag()`

```js
gag(key, cooldownSec, fn)   // คืน true ถ้าได้เล่น
```
- จำเวลาเล่นล่าสุดของแต่ละ `key` (เก็บใน memory ของหน้า ไม่ใช้ storage)
- ไม่เล่นถ้า: ยังอยู่ใน cooldown, `paused === true`
- `fn` ต้องรองรับ `REDUCED` เอง (ใช้ `tween`/`popIn`/`popOut` เดิมที่ข้ามแอนิเมชันอยู่แล้ว และ `particles` ที่ปิดตัวเองอยู่แล้ว)
- มุกที่ไม่ผ่านประตู: ข้ามเงียบ ๆ ไม่ log

---

## A. แยกร่างด้วยหุ่นก๊อปปี้

### ปัญหาที่แก้
`castFor()` ผูก 1 ชนิด subagent กับ 1 ตัวละคร ถ้าสั่ง general หลายตัวพร้อมกัน ตัวที่ 2 ไปยืมเดคิสุงิ (ดูเหมือนงานสืบค้น) และเมื่อทุกตัวไม่ว่าง subagent สองตัวจะใช้ร่างเดียวกัน ป้ายสลับไปมา

### การเลือกร่าง: `castFor(type)`
1. หา `base` = ตัวละครหลักของชนิดนั้น (กฎ regex เดิม: explore/plan/test/review/อื่น ๆ → general)
2. ถ้า `base` ว่าง → ใช้ `base`
3. ถ้าโคลนของ `base` ที่มีอยู่ตัวใดว่าง → ใช้ตัวนั้น (กรณีกำลังเดินกลับกระเป๋า: ยกเลิกการรวมร่าง ให้รับงานใหม่ต่อ)
4. ถ้าโคลนยังไม่ครบ 2 → สร้างโคลนใหม่ (`makeClone(base)`)
5. ไม่งั้น → ร่างสุดท้าย (โคลนหมายเลขสูงสุด) รับงานเพิ่ม `a.jobs++`

ลบ fallback ที่ยืมตัวละครอื่นออก

### งานหลายชิ้นในร่างเดียว
- ทุกร่าง (รวมตัวจริง) มี `a.jobs` (จำนวนงานที่ถืออยู่) และ `a.liveKeys` (ชุด key ของ step ที่ถืออยู่) แทน `a.liveKey`/`a.liveUse` เดี่ยว
- `LIVE.busy[a.name]` = `a.jobs > 0`
- `finishSub(a, key)` ปิดเฉพาะ step นั้น ลด `a.jobs` และส่งงานคืน (`liveRest`) เฉพาะเมื่อ `a.jobs === 0`
- การจับคู่ `PostToolUse`(Agent) กับร่าง: หาจาก `a.liveKeys` แทน `a.liveUse`
- ป้ายแสดงตัวนับเมื่อ `a.jobs > 1`: `general③ ×4 ✎ Edit`

### โครงสร้างโคลน
`makeClone(base)` คืน agent object รูปแบบเดียวกับ `makeAgent` และ push เข้า `agents`:
- `name`: `${base.name}②` / `③` (ใช้ ②③ เป็นตัวเลขกำกับ)
- `role`: `${ชื่อไทยของ base} ${n} · หุ่นก๊อปปี้`
- `clone: true`, `base`, `n` (2 หรือ 3), `i` ไม่ซ้ำกับใคร (ให้ `liveStation` เลือกโต๊ะต่างกัน)
- `dept`, `h`, `home` = เหมือน base (home ใช้สำหรับเดินกลับเท่านั้น โคลนไม่นั่งพัก)
- skin: `THREE.SkeletonUtils.clone(base.skin.root)` + `AnimationMixer` ของตัวเอง สร้าง actions จาก clip ของ `base.skin.actions` และคัด `alias` มาจาก base
- จมูกแดง: ทรงกลมสีแดงเล็ก ๆ ติดที่ด้านหน้าศีรษะ (ตำแหน่งจาก bounding box ของ root: สูง ≈ .82h, ยื่นไปด้านหน้า) แปะเป็นลูกของ `g`
- ป้าย: `badge()` เดิม
- โต๊ะในห้องที่มีน้อยกว่า 3 สถานี (plan, rev, hq): ถ้าสถานีชนกับร่างอื่น ขยับออกด้านข้าง .9 m

### ลำดับภาพตอนแยกร่าง
1. main ที่ HQ: `gadget(m, '🤖', 'หุ่นก๊อปปี้', 'แยกร่างช่วยงาน')` (log + ป้ายลอย ไม่ต้องโชว์โมเดลที่ HQ)
2. ที่ตำแหน่ง base ตอนนั้น: ตุ๊กตา `copy-robot` popIn ข้าง base, base เล่นท่า `Pick` ครั้งเดียว
3. ฟองควัน (`particles` สีขาว) + ตุ๊กตา popOut, โคลน popIn (scale .001 → 1) ที่ตำแหน่งตุ๊กตา
4. โคลนเริ่ม `liveDo(clone, dept, …)` เดินไปโต๊ะของตัวเอง
5. log: `โนบิตะ แยกร่าง → general②`
- REDUCED: ข้าม 2–3 เหลือโคลน fade in ที่ตำแหน่งเดียวกัน

### ลำดับภาพตอนรวมร่าง (`a.jobs` เป็น 0)
1. เดินไป HQ ส่งงานแบบ `liveRest` เดิม (ถือกระดาษ, ท่า Yes/No)
2. หดลง (scale 1 → .3) แล้วสลับเป็นตุ๊กตา `copy-robot`
3. ตุ๊กตา `arc()` ไปที่หน้าท้อง main (กระเป๋า) แล้ว popOut
4. ลบออกจาก `scene`, `agents`, `LIVE.bound`, แผงทีม; dispose material/geometry ที่ clone มา
- ถ้าตอนนั้นกำลังบินหรือผ่านประตูวิเศษ: รอจนจบ `go` แล้วค่อยเริ่มข้อ 1 (ใช้การต่อ plan ตามปกติ)
- REDUCED: ข้อ 2–3 เป็น fade out

### รีเซ็ต
`goLive()`, การสลับ session และ `UserPromptSubmit` ใหม่: ลบโคลนทั้งหมดทันทีไม่มีแอนิเมชัน (`removeClone(c, {instant:true})`)

### แผงทีม
- โคลนแสดงต่อท้ายตัวจริงของมัน เยื้องเข้า (class `clone`) avatar ใช้สี dept เดียวกัน glyph `🤖`
- คลิกเลือกโคลนได้เหมือนตัวอื่น

### DEMO
- stage `eng`: โนบิตะไปรับงานที่ HQ ตามเดิม แล้วกลับห้อง ใช้หุ่นก๊อปปี้แยกเป็น 3 ร่าง แต่ละร่างแก้ 1 ไฟล์ที่ `engA/engB/engC` พร้อมกัน
- เมื่อครบทั้งสามร่าง: โคลนรวมร่างกลับ (เดินมาหาโนบิตะแล้วหดเป็นตุ๊กตาเข้ากระเป๋า main) โนบิตะถือรายงานไปส่ง HQ ตาม `handBack` เดิม
- ตัด `copy-robot` ออกจากรายการสุ่มของ `GADGETS.edit` (ให้หุ่นก๊อปปี้มีความหมายเดียวคือแยกร่าง)

---

## B. มุกจาก event ที่มีอยู่

### B1. กระเป๋าตื่นตระหนก
- นับต่อร่าง: `a.failStreak` +1 ที่ `PostToolUseFailure`, กลับเป็น 0 ที่ `PostToolUse` ของร่างนั้น
- เมื่อ `failStreak === 2`: `gag('panic', 180, …)`
- ภาพ: ร่างนั้นหันข้าง เล่นท่า `Work` สั้น ๆ, gadget 3–4 ชิ้นสุ่มจาก `GADGET_CACHE` ที่โหลดแล้ว (ไม่ใช่ชิ้นสุดท้าย) ถูกโยน `arc()` ข้ามไหล่ ตกพื้นกระดอนหนึ่งที ห่างกันชิ้นละ .35 วิ แต่ละชิ้น popOut หลังตก, bubble สลับ "ไม่ใช่อันนี้!" / "อันนี้ก็ไม่ใช่!" สุดท้าย `useGadget(a,'fix')`
- log: `{ชื่อ} ตื่นตระหนก ค้นกระเป๋า… เจอ{ชื่อของวิเศษ}`
- REDUCED: ไม่มีการโยน เหลือ bubble เดียว "ไม่ใช่อันนี้!" แล้ว `useGadget(a,'fix')`

### B2. ไทม์แมชชีน
- trigger: `PreToolUse` ที่ `tool_name==='Bash'` และ `command` ตรง `/\bgit (checkout|restore|revert|reset|stash pop)\b/`
- `gag('timemachine', 60, …)`
- ภาพ: โคลนของ prop `time-machine` (`PROP_OBJ['time-machine'][0].clone(true)`) โผล่ขึ้นจากพื้นข้างร่าง (y −0.6 → 0) ร่างยกขึ้นนั่งบน (y +.5), วงแหวน torus โปร่งหมุนรอบ 1.5 วิ, จากนั้นเครื่องจมลงพร้อมร่างกลับพื้น
- สถานะป้าย: `⏪ ย้อนเวลา` + คำสั่ง git
- ถ้าไม่มี prop (ยังไม่ build): ข้ามภาพ เหลือ log
- REDUCED: เครื่อง fade in/out ไม่มีวงแหวน

### B3. ปาร์ตี้โดรายากิ
- trigger: `Stop` ของ main ที่ `feat.todo` มี step `key` ขึ้นต้น `sub:` ≥ 3
- ผู้ร่วม: ตัวจริงที่ชื่ออยู่ใน `who` ของ step เหล่านั้น (ไม่นับโคลน ซึ่งรวมร่างไปแล้ว) + main
- ภาพ: ทุกคนเดินไปนั่งรอบโต๊ะ chabudai ห้องนั่งเล่น (ใช้ `seatsLounge` เดิมและจุดรอบโต๊ะ), โดรายากิ popIn บนโต๊ะคนละชิ้น, bubble "อิทาดาคิมัส!", ทุกคน `eat()` พร้อมกัน, รวม ≈ 6 วิ แล้ว main กลับ `hqDesk` คนอื่นนั่งพักที่ `home`
- ยกเลิกทันทีเมื่อมี `UserPromptSubmit` (ที่ไม่ใช่ agent-message) หรือ `PreToolUse` ใด ๆ เข้ามา: ลบโดรายากิที่ค้าง ล้าง plan ของผู้ร่วม แล้วปล่อยให้ live ทำงานต่อ
- ไม่ต้องมี cooldown

---

## C. กระจกพลิกโลก (worktree)

### Hook
`office-hook.py`: เพิ่ม `"isolation": 20` ใน `TOOL_FIELDS`

### โมเดล
เพิ่ม `mirror_world()` ใน `tools/blender/doraemon_gadgets.py` → `models/gadgets/mirror-world.glb`: กระจกตั้งพื้นทรงสี่เหลี่ยมมุมมน กรอบสีชมพูอมแดงแบบของวิเศษ ฐานสองขา แผ่นกระจกเป็นวัสดุเงินโลหะ (ให้ตัวกระจกเป็น mesh แยกชื่อ `Glass` เพื่อให้ฝั่งเว็บสลับเป็นวัสดุโปร่ง)
- ถ้าโหลดไม่ได้: สร้างกรอบจาก `BoxGeometry` 4 ชิ้น + plane

### พฤติกรรม
- เมื่อ `PreToolUse` Agent มี `input.isolation === 'worktree'`: ร่างที่ได้รับงาน (ตัวจริงหรือโคลน) ตั้ง `a.mirror = {obj, st}`
- ร่างเดินไปสถานีแรกตามปกติ จากนั้นกระจกโผล่ (popIn) ตรงหน้า, ร่างเดินเข้า, แล้วถูกวางไว้ "ในกระจก": หลังแผ่นกระจก .4 m, `g.scale.x = -1` (พลิกซ้ายขวา), แผ่นกระจกเป็นวัสดุเงินโปร่ง opacity .45 ให้เห็นร่างอยู่ข้างใน
- ระหว่างทำงาน: `liveDo` ของร่างที่มี `a.mirror` อัปเดตแค่สถานะ (`setState`) ไม่เปลี่ยนห้อง; ป้ายขึ้น `🪞` นำหน้า
- งานเสร็จ: ร่างเดินออกจากกระจก (scale.x กลับ 1), กระจก popOut, แล้ว `liveRest`/รวมร่างตามปกติ
- ถ้าร่างนี้รับงานหลายชิ้น (×N) และงานใดเป็น worktree: อยู่ในกระจกจนกว่า `a.jobs === 0`
- REDUCED: ไม่มีการเดินเข้าออก กระจก fade in แล้ววางร่างไว้ข้างในทันที

---

## D. Hook ใหม่

### Hook script
`office-hook.py` เก็บเพิ่ม:
- `notification_type` (ไม่ตัด)
- `message` ตัดที่ 160 ตัวอักษร
- `trigger` (ของ PreCompact: `manual` / `auto`)

### settings.json
เพิ่ม `Notification` และ `PreCompact` ใน `~/.claude/settings.json` ให้เรียกคำสั่งเดียวกับ event อื่นของ office (คัดลอกรูปแบบจาก entry ที่มีอยู่) **ต้องแสดง diff และขออนุญาตผู้ใช้ก่อนแก้**

### D1. รออนุมัติ
- trigger: `Notification` และ `notification_type === 'permission_prompt'` (ถ้าไม่มี `notification_type` แต่ `message` มีคำว่า permission ให้ถือว่าใช่)
- ไม่ผ่าน `gag()` (เป็นสถานะ ไม่ใช่มุก)
- ภาพ: main หันหน้าเข้ากล้อง (หมุนตาม `camera.position`), sprite 🔔 สั่นเหนือหัว, ป้ายลอย "🔔 รอคุณอนุมัติ", badge `! รอคุณ` tone ใหม่ `wait` (ขอบสีเหลือง)
- `document.title` เติม `🔔 ` นำหน้า
- ปิดเมื่อมี event ถัดไปใด ๆ ของ session นั้น (`PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `UserPromptSubmit`, `Stop`): เอากระดิ่งและป้ายออก, คืน title, คืน `main.state` ที่เก็บไว้ก่อนเข้าสถานะรอ (แล้ว event นั้นจะอัปเดตต่อตามปกติ)
- REDUCED: กระดิ่งไม่สั่น

### D2. ย่อความจำ
- trigger: `PreCompact`
- `gag('compact', 30, …)`
- ภาพ: main เดินไป `hqBoard`, กระดาษ 5 แผ่น (plane สีขาว) `arc()` จากกระดานลงขนมปังที่ลอยตรงหน้า ห่างกันแผ่นละ .2 วิ, แล้ว `eat(m,'memory-bread')`, bubble "ย่อความจำแล้ว!"
- log: `โดราเอมอน ย่อความจำ (auto|manual)`
- REDUCED: ไม่มีกระดาษบิน เหลือ `eat` และ bubble

---

## การทดสอบ

### สคริปต์จำลอง event
`tools/fake-events.py <scenario>` เขียน event ต่อท้าย `live/events.jsonl` ตามจังหวะเวลาจริง (มี sleep ระหว่าง event) ใช้ session_id ปลอมที่ขึ้นต้น `fake-`

Scenarios:
| ชื่อ | เนื้อหา | สิ่งที่ต้องเห็น |
|---|---|---|
| `clones3` | general 3 ตัวพร้อมกัน แต่ละตัว Edit 2 ครั้ง แล้วจบทีละตัว | โนบิตะ + ② + ③ คนละโต๊ะ, step 3 อัน, รวมร่างครบ ไม่มีของค้าง |
| `clones8` | general 8 ตัวพร้อมกัน | 3 ร่าง, ③ แสดง ×6, ตัวนับลดลงตามงานที่จบ |
| `explore2` | Explore 2 + general 1 | เดคิสุงิ + เดคิสุงิ②, ไม่มีใครถูกยืม |
| `panic` | main Bash fail 2 ครั้งติด | กระเป๋าตื่นตระหนก 1 ครั้ง; รันซ้ำทันทีไม่เกิดอีก (cooldown) |
| `timemachine` | Bash `git restore src/a.ts` | ไทม์แมชชีน 1 ครั้ง |
| `party` | general 2 + Explore 1 + Plan 1 แล้ว Stop | ปาร์ตี้ที่ห้องนั่งเล่น; ส่ง UserPromptSubmit ระหว่างปาร์ตี้ → ยกเลิกทันที |
| `mirror` | general 1 ที่มี `isolation: worktree` | เดินเข้ากระจก ทำงานข้างใน ออกมาตอนจบ |
| `permission` | Notification permission_prompt → รอ 5 วิ → PreToolUse | กระดิ่ง + title 🔔 แล้วหายเมื่อ tool รัน |
| `compact` | PreCompact auto | กระดาษบินลงขนมปัง กินแล้ว log |

### ตรวจในเบราว์เซอร์ (preview `anime-office`)
- รันแต่ละ scenario แล้วดูด้วย screenshot + `read_page` (แผงทีม, step bar, log)
- ตรวจไม่มีของค้าง: นับ `scene.children.length` ก่อนและหลัง scenario (ผ่าน `javascript_tool`) ต้องเท่ากัน
- ตรวจ `agents.length` กลับเป็น 6 หลังโคลนรวมร่าง
- ไม่มี error ใน console
- รันซ้ำทั้งชุดด้วย `resize_window` + reduced motion (emulate ผ่าน DevTools ไม่ได้ ใช้ query flag `?reduced=1` ที่บังคับ `REDUCED=true` เพื่อทดสอบเท่านั้น)
- DEMO: ปล่อยรันจนถึง stage eng เห็นการแยก 3 ร่างและรวมร่าง

## นอกขอบเขต
- โมเดลใหม่นอกจากกระจกพลิกโลก
- การแยกร่างของ main (โดราเอมอนเอง)
- มุกจาก `idle_prompt` และ notification ชนิดอื่น
- เสียง
