import type { EngineInterface, Register } from 'claude-code'

import { atom, read, update } from 'claude-code'
import { config, type Config } from './config'
import { feedLine } from './feed'
import { EMPTY } from './state'
import { IDLE_MS, statusText, step } from './status'

// Everything that touches $ lives in this file: the engine follows $ only into functions declared
// beside the hooks. feed.ts, status.ts and config.ts hold the pure logic.

const crewAtom = atom({ plugin: 'office', key: 'crew' } as const, EMPTY)
const shownAtom = atom({ plugin: 'office', key: 'shown' } as const, null)
const pidAtom = atom({ plugin: 'office', key: 'serverPid' } as const, null)
const warnedAtom = atom({ plugin: 'office', key: 'warned' } as const, false)
const writtenAtom = atom({ plugin: 'office', key: 'written' } as const, 0)

// the person's settings; register runs again on every load, so this is always the current copy
let cfg: Config = config({})

const MAX_BYTES = 400_000, KEEP_LINES = 1500, CHECK_EVERY = 200

// append with the shell's O_APPEND, safe while several sessions write the same feed
async function appendLine($: EngineInterface, dir: string, line: string) {
  if (!(await $.fs.exists(dir))) {
    if (!(await read($, warnedAtom))) {
      await update($, warnedAtom, () => true)
      await $.ui.toast(`office: ไม่พบโฟลเดอร์ ${dir}`)
    }
    return
  }
  const file = `${dir}/live/events.jsonl`
  await $.process.run(['sh', '-c', 'mkdir -p "$(dirname "$1")" && cat >> "$1"', 'sh', file], { stdin: line + '\n', timeoutMs: 2000 })
  await update($, writtenAtom, v => v + 1)
  if ((await read($, writtenAtom)) % CHECK_EVERY === 0) {
    // past the size cap keep only the newest lines, as office-hook.py did
    await $.process.run(['sh', '-c', '[ "$(wc -c < "$1")" -gt "$2" ] && tail -n "$3" "$1" > "$1.tmp" && mv "$1.tmp" "$1"; true',
      'sh', file, String(MAX_BYTES), String(KEEP_LINES)], { timeoutMs: 5000 })
  }
}

// show the line only when its text changes; undefined clears it
async function show($: EngineInterface, text: string | undefined) {
  if (!cfg.statusLine || (await read($, shownAtom)) === (text ?? null)) return
  await update($, shownAtom, () => text ?? null)
  await $.ui.status(text)
}

// every classic event: let it run untouched, then write its feed line and update the status line;
// the mod never blocks Claude
async function tap($: EngineInterface, e: any, next: (e: any) => Promise<any>) {
  const result = await next(e)
  try { await appendLine($, cfg.officeDir, JSON.stringify(feedLine(e, Date.now() / 1000))) } catch {}
  try {
    const now = await $.clock.now()
    await update($, crewAtom, c => step(c, e, now))
    await show($, statusText(await read($, crewAtom)))
  } catch {}
  return result
}

// /office opens the Doraemon office; /office <name> opens another page of the office folder
const PAGES: Record<string, string> = { '': 'agent-office-doraemon.html', doraemon: 'agent-office-doraemon.html', neo: 'agent-office-neo.html' }
const officeUrl = (page: string) => `http://127.0.0.1:${cfg.port}/${page}`

async function isUp($: EngineInterface, url: string) {
  try { return (await $.http.fetch(url, { method: 'HEAD' })).ok } catch { return false }
}

// /office: reuse a server already answering on the port (anyone's), else start one in the background,
// then open the page in the default browser and give the link for Claude's own browser pane
async function openOffice($: EngineInterface, name: string): Promise<string> {
  const page = PAGES[name.trim().toLowerCase()]
  if (!page) return `ไม่มีหน้า "${name.trim()}" ใช้ /office หรือ /office neo`
  const url = officeUrl(page)
  let started = false
  if (!(await isUp($, url))) {
    if (!(await $.fs.exists(`${cfg.officeDir}/${page}`))) return `ไม่พบหน้า office ที่ ${cfg.officeDir} ตั้งค่า officeDir ใน /config`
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

async function officeCommand($: EngineInterface, e: any) {
  return { text: await openOffice($, String(e.args ?? '')) }
}

// stop only the server this mod started; one the person started has no pid here
async function sessionEnd($: EngineInterface, e: any, next: (e: any) => Promise<any>) {
  const result = await next(e)
  const pid = await read($, pidAtom)
  if (pid !== null) {
    await update($, pidAtom, () => null)
    try { await $.process.run(['kill', String(pid)], { timeoutMs: 2000 }) } catch {}
  }
  return result
}

// once a second: a crew idle for IDLE_MS gets its line cleared
async function sessionStart($: EngineInterface, e: any, next: (e: any) => Promise<any>) {
  const result = await next(e)
  await $.command.register({ name: 'office', description: 'เปิด Doraemon Office ในเบราว์เซอร์ (/office neo เปิดหน้า neo)' })
  $.clock.every(1000, async () => {
    const crew = await read($, crewAtom)
    if (crew.idleSince !== null && (await $.clock.now()) - crew.idleSince >= IDLE_MS) await show($, undefined)
  })
  return result
}
// a hook that fails anyway hands the event on rather than gating it
function pass($: EngineInterface, e: any, next: any) {
  return next.called ? undefined : next(e)
}

export const register: Register = (on, options) => {
  cfg = config(options)
  on('classic.UserPromptSubmit', tap).catch(pass)
  on('classic.PreToolUse', tap).catch(pass)
  on('classic.PostToolUse', tap).catch(pass)
  on('classic.PostToolUseFailure', tap).catch(pass)
  on('classic.SubagentStart', tap).catch(pass)
  on('classic.SubagentStop', tap).catch(pass)
  on('classic.Stop', tap).catch(pass)
  on('classic.Notification', tap).catch(pass)
  on('classic.PreCompact', tap).catch(pass)
  on('session.start', sessionStart)
  on('session.end', sessionEnd)
  on('command.run', { command: 'office' }, officeCommand)
}
