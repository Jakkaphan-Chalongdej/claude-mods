import type { Config } from './config'
import { BANK, BEARER, EMAIL, NAMED, NAMED_JSON, PEM, PHONE_LAND, PHONE_MOBILE, THAI_ID, TOKENS, codeLike, emailAllowed, isPlaceholder, thaiIdValid } from './detect'
import { Labeler, type Counts } from './detect'

function namedValue(lb: Labeler, dq?: string, sq?: string, bare?: string): string | null {
  const v = dq ?? sq ?? bare ?? ''
  if (isPlaceholder(v) || (bare !== undefined && codeLike(v))) return null
  const l = lb.label('SECRET', v)
  const wrap = dq !== undefined ? '"' : sq !== undefined ? "'" : ''
  return `${wrap}${l}${wrap}`
}

export function maskText(text: string, cfg: Config, lb: Labeler): string {
  let s = text.replace(PEM, m => lb.label('SECRET', m))
  for (const re of TOKENS) s = s.replace(re, m => lb.label('SECRET', m))
  s = s.replace(BEARER, (_m, pre: string, tok: string) => pre + lb.label('SECRET', tok))
  s = s.replace(NAMED, (m, lead: string, q: string, name: string, sep: string, dq?: string, sq?: string, bare?: string) => {
    const v = namedValue(lb, dq, sq, bare)
    return v === null ? m : `${lead}${q}${name}${q}${sep}${v}`
  })
  s = s.replace(NAMED_JSON, (m, q: string, name: string, sep: string, dq?: string, sq?: string, bare?: string) => {
    const v = namedValue(lb, dq, sq, bare)
    return v === null ? m : `${q}${name}${q}${sep}${v}`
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

// base64 payloads (a Read image or pdf, MCP image/audio blocks, notebook image outputs) are
// opaque: scanning them corrupts the bytes and finds nothing real, so they pass and are counted
function opaque(o: Record<string, unknown>, k: string): boolean {
  if (k.startsWith('image/')) return true
  if (typeof o[k] !== 'string') return false
  if (k === 'base64') return true
  return k === 'data' && (o.type === 'base64' || 'mimeType' in o || 'mediaType' in o || 'media_type' in o)
}

export function maskDeep(value: unknown, cfg: Config): { value: unknown; counts: Counts; images: number } {
  const lb = new Labeler()
  let images = 0
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return maskText(v, cfg, lb)
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>
      const before = images
      const out: Record<string, unknown> = {}
      for (const k of Object.keys(o)) {
        if (opaque(o, k)) { images++; out[k] = o[k] } else out[k] = walk(o[k])
      }
      // an image or pdf block that carried no payload of its own (a URL, say) is still unchecked
      if ((o.type === 'image' || o.type === 'pdf') && images === before) images++
      return out
    }
    return v
  }
  const result = walk(value)
  return { value: result, counts: lb.counts(), images }
}
