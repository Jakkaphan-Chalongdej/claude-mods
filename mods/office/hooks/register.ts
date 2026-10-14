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

// once a second: a crew idle for IDLE_MS gets its line cleared
async function sessionStart($: EngineInterface, e: any, next: (e: any) => Promise<any>) {
  const result = await next(e)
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
}
