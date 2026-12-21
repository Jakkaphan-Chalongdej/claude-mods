export type Kind = 'TH-ID' | 'PHONE' | 'EMAIL' | 'BANK' | 'SECRET'
export type Counts = Partial<Record<Kind, number>>

export function thaiIdValid(d: string): boolean {
  if (!/^\d{13}$/.test(d)) return false
  let sum = 0
  for (let i = 0; i < 12; i++) sum += Number(d[i]) * (13 - i)
  return (11 - (sum % 11)) % 10 === Number(d[12])
}

// Stable labels per value within one result. Stores values only in memory for
// the lifetime of one masking call; counts() exposes numbers only.
export class Labeler {
  private seen = new Map<string, number>()
  private n: Counts = {}
  label(kind: Kind, value: string): string {
    const key = kind + '\0' + value
    let i = this.seen.get(key)
    if (i === undefined) {
      i = (this.n[kind] ?? 0) + 1
      this.n[kind] = i
      this.seen.set(key, i)
    }
    return `[${kind}#${i}]`
  }
  counts(): Counts {
    return { ...this.n }
  }
}

// All patterns are anchored by lookbehinds or literals so they stay linear on long digit/word runs.
const NB = '(?<![\\d.])'
const NA = '(?!\\d)(?!\\.\\d)'

// Unterminated blocks (truncated output) are masked to the end of the string.
export const PEM = /-----BEGIN [A-Z ]*PRIVATE KEY-----(?:[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----|[\s\S]*$)/g
export const BEARER = /(?<![A-Za-z])(Bearer\s+)([\w.~+/=-]{20,})/gi
export const TOKENS: RegExp[] = [
  /sk-ant-[\w-]{20,}/g,
  /(?<![\w-])sk-[\w-]{20,}/g,
  /(?<![\w-])[sr]k_live_[A-Za-z0-9]{24,}/g,
  /gh[pousr]_[A-Za-z0-9]{30,}/g,
  /github_pat_\w{20,}/g,
  /AKIA[0-9A-Z]{16}/g,
  /xox[bpas]-[\w-]{10,}/g,
  /AIza[\w-]{35}/g,
  /eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/g,
]
const KEYNAME = '[\\w.-]{0,64}?(?:SECRET|TOKEN|PASSWORD|PASSWD|API_?KEY|PRIVATE_KEY)[\\w.-]{0,64}'
const VALUE = `(?:"([^"\\n]*)"|'([^'\\n]*)'|([^\\s"',;]+))`
// KEY=value or key: value only where a key starts its line (env files, YAML, TOML), so code
// such as `const token = ...` or `password: string` inside a type is never read as a secret
export const NAMED = new RegExp(`^([ \\t]*(?:export[ \\t]+)?)(["']?)(${KEYNAME})\\2([ \\t]*[:=][ \\t]*)${VALUE}`, 'gim')
// "key": value anywhere: JSON, minified on one line included
export const NAMED_JSON = new RegExp(`(?<![\\w.-])(["'])(${KEYNAME})\\1([ \\t]*:[ \\t]*)${VALUE}`, 'gi')
export const THAI_ID = new RegExp(`${NB}\\d[-\\s]?\\d{4}[-\\s]?\\d{5}[-\\s]?\\d{2}[-\\s]?\\d${NA}`, 'g')
export const BANK = new RegExp(
  `((?<![A-Za-z])(?:account|acct|SCB|KBank|BBL|KTB|BAY|TTB)(?![A-Za-z_])|บัญชี|กสิกร|ไทยพาณิชย์|ธนาคารกรุงเทพ|กรุงไทย)([\\s\\S]{0,30}?)${NB}(\\d{3}-?\\d-?\\d{5}-?\\d|\\d{10,12})${NA}`,
  'gi',
)
// 081-234-5678 and 08-1234-5678; 02-123-4567 and 0-2123-4567
export const PHONE_MOBILE = new RegExp(`${NB}(?:\\+66[-\\s]?|0)[689](?:\\d[-\\s]?\\d{3}|[-\\s]?\\d{4})[-\\s]?\\d{4}${NA}`, 'g')
export const PHONE_LAND = new RegExp(`${NB}0(?:[2-7][-\\s]?\\d{3}|[-\\s]?[2-7]\\d{3})[-\\s]?\\d{4}${NA}`, 'g')
// a letter TLD keeps react@18.2.0 out; git@host is a remote, not a person
export const EMAIL = /(?<![\w.+-])(?!git@)[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}(?![\w-])(?!\.[\w-])/g

// the labels this mod writes, as they read in text the model sends back
export function labelsIn(text: string): string[] {
  return [...new Set(text.match(/\[(?:TH-ID|PHONE|EMAIL|BANK|SECRET)#\d+\]/g) ?? [])]
}

export function isPlaceholder(v: string): boolean {
  return v === '' || /^<.*>$/.test(v) || /^x+$/i.test(v) || /^changeme$/i.test(v) || /^\[[A-Z-]+#\d+\]$/.test(v)
}

// a bare value that is code, not a secret: a type, a literal keyword, a number, a call,
// member access (process.env.X, req.headers.y), or the rest of an operator (=, ==, =>)
export function codeLike(v: string): boolean {
  return /^[=(>]/.test(v) || /^\d+$/.test(v) ||
    /^(?:string|number|boolean|null|undefined|true|false|object|any|none|nil)(?![\w$])/i.test(v) ||
    /^[A-Za-z_$][\w$]*(?:\??\.[A-Za-z_$]|\[)/.test(v) || /^[\w$.]+\(/.test(v)
}

export function emailAllowed(e: string): boolean {
  return /^noreply@anthropic\.com$/i.test(e) || /@example\.(com|org)$/i.test(e)
}
