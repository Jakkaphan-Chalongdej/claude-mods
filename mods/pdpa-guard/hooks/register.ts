import type { EngineInterface, Register } from 'claude-code'

import { atom, read, update } from 'claude-code'
import { config, type Config } from './config'
import { Labeler, type Counts } from './detect'
import { maskDeep, maskText } from './mask'
import { bashTouchesSecrets, isSecretPath } from './paths'

// Everything that touches $ lives in this file; config, paths, detect and mask are pure.

const maskedAtom = atom({ plugin: 'pdpa-guard', key: 'masked' } as const, 0)

// the person's settings; register runs again on every load, so this is always the current copy
let cfg: Config = config({})

const IMAGE = /\.(png|jpe?g|gif|webp|pdf)$/i
const GUARD_FAILED = 'pdpa-guard: ตรวจไม่สำเร็จ จึงบล็อกไว้ก่อน'
const MASK_FAILED = 'pdpa-guard: ซ่อนข้อมูลไม่สำเร็จ จึงไม่ส่งผลลัพธ์'
const secretDeny = (p: string) => ({ deny: `pdpa-guard: ${p} เป็นไฟล์ความลับ ห้ามอ่าน ถ้าจำเป็นให้ถามบอสก่อน` })

const summary = (c: Counts) => Object.entries(c).map(([k, n]) => `${k}×${n}`).join(', ')
const total = (c: Counts) => Object.values(c).reduce((a, n) => a + (n ?? 0), 0)

// only counts and kinds are ever shown, never a detected value
async function report($: EngineInterface, tool: string, counts: Counts, images: number) {
  try {
    const n = total(counts)
    if (n > 0) {
      await $.ui.toast(`pdpa-guard: ซ่อน ${n} รายการ (${summary(counts)}) ใน ${tool}`)
      await update($, maskedAtom, v => v + n)
      await $.ui.status(`🛡 PDPA ซ่อนแล้ว ${await read($, maskedAtom)}`)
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
const filePathRule = (e: any) => isSecretPath(e.file_path, cfg.allowPaths) ? secretDeny(e.file_path) : null
const readRule = (e: any) => {
  if (isSecretPath(e.file_path, cfg.allowPaths)) return secretDeny(e.file_path)
  if (cfg.blockImages && IMAGE.test(e.file_path))
    return { deny: 'pdpa-guard: ไฟล์ภาพ/PDF ตรวจข้อมูลส่วนบุคคลไม่ได้ จึงบล็อกไว้ (ปิดได้ที่ blockImages)' }
  return null
}
const notebookRule = (e: any) => isSecretPath(e.notebook_path, cfg.allowPaths) ? secretDeny(e.notebook_path) : null
const grepRule = (e: any) => {
  for (const p of [e.path, e.glob]) if (typeof p === 'string' && isSecretPath(p, cfg.allowPaths)) return secretDeny(p)
  return null
}
const bashRule = (e: any) => {
  const why = bashTouchesSecrets(e.command, cfg.allowPaths)
  return why === null ? null : { deny: `pdpa-guard: ${why}` }
}

export const register: Register = (on, options) => {
  cfg = config(options)

  on('tool.call', { tool: 'Read' }, ($, e: any, next: any) => readRule(e) ?? next(e))
    .catch(($, e, next: any) => next.called ? next(e) : { deny: GUARD_FAILED })
  on('tool.call', { tool: 'Edit' }, ($, e: any, next: any) => filePathRule(e) ?? next(e))
    .catch(($, e, next: any) => next.called ? next(e) : { deny: GUARD_FAILED })
  on('tool.call', { tool: 'Write' }, ($, e: any, next: any) => filePathRule(e) ?? next(e))
    .catch(($, e, next: any) => next.called ? next(e) : { deny: GUARD_FAILED })
  on('tool.call', { tool: 'NotebookEdit' }, ($, e: any, next: any) => notebookRule(e) ?? next(e))
    .catch(($, e, next: any) => next.called ? next(e) : { deny: GUARD_FAILED })
  on('tool.call', { tool: 'Grep' }, ($, e: any, next: any) => grepRule(e) ?? next(e))
    .catch(($, e, next: any) => next.called ? next(e) : { deny: GUARD_FAILED })
  on('tool.call', { tool: 'Bash' }, ($, e: any, next: any) => bashRule(e) ?? next(e))
    .catch(($, e, next: any) => next.called ? next(e) : { deny: GUARD_FAILED })

  // every tool, MCP included: let it run, then mask what the model would read
  on('tool.call', mask).catch(() => ({ deny: MASK_FAILED }))
}
