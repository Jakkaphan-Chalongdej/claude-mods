import type { Config } from './config'
import { BANK, BEARER, EMAIL, NAMED, PEM, PHONE_LAND, PHONE_MOBILE, THAI_ID, TOKENS, emailAllowed, isPlaceholder, thaiIdValid } from './detect'
import { Labeler, type Counts } from './detect'

export function maskText(text: string, cfg: Config, lb: Labeler): string {
  let s = text.replace(PEM, m => lb.label('SECRET', m))
  for (const re of TOKENS) s = s.replace(re, m => lb.label('SECRET', m))
  s = s.replace(BEARER, (_m, pre: string, tok: string) => pre + lb.label('SECRET', tok))
  s = s.replace(NAMED, (m, name: string, q: string, sep: string, dq?: string, sq?: string, bare?: string) => {
    const v = dq ?? sq ?? bare ?? ''
    if (isPlaceholder(v)) return m
    const l = lb.label('SECRET', v)
    const wrap = dq !== undefined ? '"' : sq !== undefined ? "'" : ''
    return `${name}${q}${sep}${wrap}${l}${wrap}`
  })
  s = s.replace(THAI_ID, m => {
    const d = m.replace(/\D/g, '')
    return thaiIdValid(d) ? lb.label('TH-ID', d) : m
  })
  s = s.replace(BANK, (_m, kw: string, gap: string, num: string) => kw + gap + lb.label('BANK', num.replace(/\D/g, '')))
  s = s.replace(PHONE_MOBILE, m => lb.label('PHONE', m.replace(/\D/g, '').replace(/^66/, '0')))
  s = s.replace(PHONE_LAND, m => lb.label('PHONE', m.replace(/\D/g, '')))
  if (cfg.maskEmail) s = s.replace(EMAIL, m => (emailAllowed(m) ? m : lb.label('EMAIL', m.toLowerCase())))
  return s
}

export function maskDeep(value: unknown, cfg: Config): { value: unknown; counts: Counts; images: number } {
  const lb = new Labeler()
  let images = 0
  const walk = (v: unknown, skipB64: boolean): unknown => {
    if (typeof v === 'string') return maskText(v, cfg, lb)
    if (Array.isArray(v)) return v.map(x => walk(x, skipB64))
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>
      const src = o.source as { type?: unknown } | undefined
      const img = o.type === 'image' || o.type === 'pdf' || src?.type === 'base64'
      if (img) images++
      const skip = skipB64 || img
      const out: Record<string, unknown> = {}
      for (const k of Object.keys(o)) {
        const keep = typeof o[k] === 'string' && ((skip && k === 'base64') || (o.type === 'base64' && k === 'data'))
        out[k] = keep ? o[k] : walk(o[k], skip)
      }
      return out
    }
    return v
  }
  const result = walk(value, false)
  return { value: result, counts: lb.counts(), images }
}
