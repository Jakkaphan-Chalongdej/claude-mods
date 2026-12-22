import type { EngineInterface, Register } from 'claude-code'

import { atom, read, update } from 'claude-code'
import { config, type Config } from './config'
import { Labeler, labelsIn, type Counts } from './detect'
import { maskDeep, maskText } from './mask'
import { bashTouchesSecrets, globTouchesSecrets, isSecretPath } from './paths'

// Everything that touches $ lives in this file; config, paths, detect and mask are pure.

const maskedAtom = atom({ plugin: 'pdpa-guard', key: 'masked' } as const, 0)

// the person's settings; register runs again on every load, so this is always the current copy
let cfg: Config = config({})

const IMAGE = /\.(png|jpe?g|gif|webp|pdf)$/i
const GUARD_FAILED = 'pdpa-guard: ตรวจไม่สำเร็จ จึงบล็อกไว้ก่อน'
const MASK_FAILED = 'pdpa-guard: ซ่อนข้อมูลไม่สำเร็จ จึงไม่ส่งผลลัพธ์'
const secretDeny = (p: string) => ({ deny: `pdpa-guard: ${p} เป็นไฟล์ความลับ ห้ามอ่าน ถ้าจำเป็นให้ถามผู้ใช้ก่อน` })

const summary = (c: Counts) => Object.entries(c).map(([k, n]) => `${k}×${n}`).join(', ')
const total = (c: Counts) => Object.values(c).reduce((a, n) => a + (n ?? 0), 0)

// the shield stays in the status line for the whole session: plain until something is masked, then the session count
async function showShield($: EngineInterface) {
  const n = await read($, maskedAtom)
  await $.ui.status(n > 0 ? `🛡 PDPA ซ่อนแล้ว ${n}` : '🛡 PDPA')
}

// a reload runs session.start again; the count lives in $.state, so the shield keeps it
async function sessionStart($: EngineInterface, e: any, next: (e: any) => Promise<any>) {
  const result = await next(e)
  try { await showShield($) } catch {}
  return result
}

// only counts and kinds are ever shown, never a detected value
async function report($: EngineInterface, tool: string, counts: Counts, images: number) {
  try {
    const n = total(counts)
    if (n > 0) {
      await $.ui.toast(`pdpa-guard: ซ่อน ${n} รายการ (${summary(counts)}) ใน ${tool}`)
      await update($, maskedAtom, v => v + n)
      await showShield($)
    }
    if (images > 0) await $.ui.toast('pdpa-guard: มีภาพ/PDF ที่ตรวจไม่ได้ส่งให้โมเดล')
  } catch {}
}

// masking runs inside its own try/catch and answers the deny itself: a deny returned normally is
// honored after next ran, and the raw result is never what comes back
async function mask($: EngineInterface, e: any, next: (e: any) => Promise<any>) {
  const ran = await next(e)
  if (ran.deny) return ran
  try {
    return await maskRan($, e, ran)
  } catch {
    return { deny: MASK_FAILED }
  }
}

async function maskRan($: EngineInterface, e: any, ran: any) {
  if (ran.isError) {
    const lb = new Labeler()
    const masked = maskText(String(ran.text ?? ''), cfg, lb)
    const counts = lb.counts()
    if (total(counts) === 0) return ran
    void report($, e.tool, counts, 0).catch(() => {})
    return { deny: masked }
  }
  const m = maskDeep(ran.result, cfg)
  if (total(m.counts) === 0 && m.images === 0) return ran
  // fire and forget: a hung toast must not stall the tool result
  void report($, e.tool, m.counts, m.images).catch(() => {})
  return { result: m.value, context: ran.context }
}

// the pure rules: a deny text, or null to let the call through
const readRule = (e: any) => {
  if (isSecretPath(e.file_path, cfg.allowPaths)) return secretDeny(e.file_path)
  if (cfg.blockImages && IMAGE.test(e.file_path))
    return { deny: 'pdpa-guard: ไฟล์ภาพ/PDF ตรวจข้อมูลส่วนบุคคลไม่ได้ จึงบล็อกไว้ (ปิดได้ที่ blockImages)' }
  return null
}
const grepRule = (e: any) => {
  for (const p of [e.path, e.glob]) if (typeof p === 'string' && isSecretPath(p, cfg.allowPaths)) return secretDeny(p)
  const why = typeof e.glob === 'string' ? globTouchesSecrets(e.glob, cfg.allowPaths) : null
  return why === null ? null : { deny: `pdpa-guard: ${why}` }
}
const bashRule = (e: any) => {
  const why = bashTouchesSecrets(e.command, cfg.allowPaths)
  return why === null ? null : { deny: `pdpa-guard: ${why}` }
}

// a write that carries a label the model only saw masked would put the label over the real
// value: deny unless the file on disk already holds that label text (a missing file is empty)
async function writeRule($: EngineInterface, path: unknown, text: unknown) {
  if (isSecretPath(path as string, cfg.allowPaths)) return secretDeny(path as string)
  const labels = labelsIn(typeof text === 'string' ? text : '')
  if (labels.length === 0) return null
  const p = path as string
  const current = (await $.fs.exists(p)) ? await $.fs.read(p) : ''
  const missing = labels.find(l => !String(current).includes(l))
  return missing === undefined ? null
    : { deny: `pdpa-guard: ข้อความที่จะเขียนมีป้ายที่ถูกซ่อนไว้ (${missing}) ห้ามเขียนทับข้อมูลจริง ให้ถามผู้ใช้` }
}

export const register: Register = (on, options) => {
  cfg = config(options)

  on('tool.call', { tool: 'Read' }, ($, e: any, next: any) => readRule(e) ?? next(e))
    .catch(($, e, next: any) => next.called ? next(e) : { deny: GUARD_FAILED })
  on('tool.call', { tool: 'Edit' }, async ($, e: any, next: any) => (await writeRule($, e.file_path, e.new_string)) ?? next(e))
    .catch(($, e, next: any) => next.called ? next(e) : { deny: GUARD_FAILED })
  on('tool.call', { tool: 'Write' }, async ($, e: any, next: any) => (await writeRule($, e.file_path, e.content)) ?? next(e))
    .catch(($, e, next: any) => next.called ? next(e) : { deny: GUARD_FAILED })
  on('tool.call', { tool: 'NotebookEdit' }, async ($, e: any, next: any) => (await writeRule($, e.notebook_path, e.new_source)) ?? next(e))
    .catch(($, e, next: any) => next.called ? next(e) : { deny: GUARD_FAILED })
  on('tool.call', { tool: 'Grep' }, ($, e: any, next: any) => grepRule(e) ?? next(e))
    .catch(($, e, next: any) => next.called ? next(e) : { deny: GUARD_FAILED })
  on('tool.call', { tool: 'Bash' }, ($, e: any, next: any) => bashRule(e) ?? next(e))
    .catch(($, e, next: any) => next.called ? next(e) : { deny: GUARD_FAILED })

  // every tool, MCP included: let it run, then mask what the model would read
  on('tool.call', mask).catch(() => ({ deny: MASK_FAILED }))

  on('session.start', sessionStart)
}
