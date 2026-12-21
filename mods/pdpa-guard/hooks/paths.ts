const SAFE_ENV = /^\.env.*\.(example|sample|template)$/

function basename(p: string): string {
  const s = p.replace(/\/+$/, '')
  return s.slice(s.lastIndexOf('/') + 1)
}

// macOS and Windows disks ignore case: .ENV and ID_RSA open the same file as .env and id_rsa
function secretName(name: string): boolean {
  const b = name.toLowerCase()
  if (SAFE_ENV.test(b)) return false
  if (b === '.env' || b.startsWith('.env.')) return true
  if (/^.+\.(pem|key|p12|pfx)$/.test(b)) return true
  if (/^id_(rsa|ed25519|ecdsa)/.test(b)) return !b.endsWith('.pub')
  if (/^credentials.*\.json$/.test(b)) return true
  return ['credentials', '.git-credentials', '.envrc', '.pgpass', '.npmrc', '.pypirc', '.netrc'].includes(b)
}

function globToRegExp(glob: string): RegExp {
  let re = ''
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i] as string
    if (c === '*') {
      if (glob[i + 1] === '*') { i++; if (glob[i + 1] === '/') { i++; re += '(.*/)?' } else re += '.*' } else re += '[^/]*'
    } else if (c === '?') re += '[^/]'
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  }
  return new RegExp('^' + re + '$')
}

function normalize(path: string): string {
  const out: string[] = []
  for (const part of path.split('/')) {
    if (part === '.' || (part === '' && out.length > 0)) continue
    if (part === '..' && out.length > 0 && out[out.length - 1] !== '..' && out[out.length - 1] !== '') out.pop()
    else out.push(part)
  }
  return out.join('/')
}

function allowed(path: string, allow: string[]): boolean {
  const p = normalize(path)
  return allow.some(g => {
    const re = globToRegExp(g.replace(/^\.\//, ''))
    if (re.test(p)) return true
    // a relative glob also matches the tail of an absolute path
    const parts = p.split('/')
    for (let i = 1; i < parts.length; i++) if (re.test(parts.slice(i).join('/'))) return true
    return false
  })
}

export function isSecretPath(path: string, allow: string[]): boolean {
  if (!secretName(basename(path))) return false
  return !allowed(path, allow)
}

const SEP = /[\s;|&<>()]+/
const CANON = ['.env', '.env.local', '.env.production', 'id_rsa', 'id_ed25519', 'id_ecdsa', 'x.pem', 'x.key', 'x.p12', 'x.pfx', 'credentials.json', 'credentials', '.git-credentials', '.envrc', '.pgpass', '.npmrc', '.netrc', '.pypirc']
const WRAPPERS = new Set(['sudo', 'command', 'exec', 'time', 'nohup', 'xargs', 'builtin', 'nice'])

function clean(t: string): string {
  return t.replace(/["'\\]/g, '')
}

function envReason(w: string[]): string | null {
  let i = 0
  for (let guard = 0; guard < 20 && i < w.length; guard++) {
    const cmd = basename(w[i] as string)
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(w[i] as string)) { i++; continue }
    if (WRAPPERS.has(cmd)) {
      i++
      while (i < w.length && (w[i] as string).startsWith('-')) i++
      continue
    }
    if (cmd === 'env') {
      i++
      while (i < w.length) {
        const t = w[i] as string
        if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(t)) i++
        else if (t === '-u' || t === '-C' || t === '-S') i += 2
        else if (t.startsWith('-')) i++
        else break
      }
      if (i >= w.length) return 'env แสดงค่า environment ที่อาจมีความลับ'
      continue
    }
    if (cmd === 'printenv') return 'printenv แสดงค่า environment ที่อาจมีความลับ'
    if (cmd === 'export' && (i === w.length - 1 || w[i + 1] === '-p')) return 'export แสดงค่า environment ที่อาจมีความลับ'
    if (cmd === 'set' && i === w.length - 1) return 'set แสดงค่า environment ที่อาจมีความลับ'
    if (cmd === 'docker' && w[i + 1] === 'inspect') return 'docker inspect เปิดเผย environment ของ container'
    return null
  }
  return null
}

// a{b,c}d -> abd, acd; innermost group first, capped so a hostile pattern stays small
function expandBraces(glob: string): string[] {
  let out = [glob]
  for (let round = 0; round < 8; round++) {
    const next: string[] = []
    let changed = false
    for (const g of out) {
      const m = /\{([^{}]*)\}/.exec(g)
      if (!m) { next.push(g); continue }
      changed = true
      for (const alt of m[1]!.split(',')) next.push(g.slice(0, m.index) + alt + g.slice(m.index + m[0].length))
    }
    out = next.slice(0, 64)
    if (!changed) break
  }
  return out
}

// a glob (Bash word or Grep's glob) that could name a secret file: the reason, or null
export function globTouchesSecrets(glob: string, allow: string[]): string | null {
  for (const t of expandBraces(glob)) {
    const b = basename(t)
    if (!/[*?[]/.test(b)) {
      if (t !== glob && isSecretPath(t, allow)) return `glob อาจตรงกับไฟล์ความลับ (${basename(glob)})`
      continue
    }
    if (/^[*?]+$/.test(b)) continue
    let re: RegExp
    try { re = globToRegExp(b.toLowerCase()) } catch { continue }
    if (CANON.some(n => re.test(n) && !allowed(t.slice(0, t.length - b.length) + n, allow))) return `glob อาจตรงกับไฟล์ความลับ (${basename(glob)})`
  }
  return null
}

export function bashTouchesSecrets(command: string, allow: string[]): string | null {
  for (const seg of command.split(/[;|&()\n`]+/)) {
    const w = seg.trim().split(/\s+/).filter(Boolean).map(clean)
    const r = envReason(w)
    if (r) return r
  }
  for (const raw of command.split(SEP)) {
    const t = clean(raw)
    if (!t) continue
    const eq = t.indexOf('=')
    for (const x of eq >= 0 ? [t, t.slice(eq + 1)] : [t]) {
      if (!x) continue
      if (/^\/proc\/[^/]+\/environ$/.test(x)) return 'อ่าน environment ของ process ที่อาจมีความลับ'
      if (isSecretPath(x, allow)) return `แตะไฟล์ความลับ ${basename(x)}`
      const g = globTouchesSecrets(x, allow)
      if (g) return g
    }
  }
  return null
}
