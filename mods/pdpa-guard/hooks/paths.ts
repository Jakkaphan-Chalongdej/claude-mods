const SAFE_ENV = /^\.env.*\.(example|sample|template)$/

function basename(p: string): string {
  const s = p.replace(/\/+$/, '')
  return s.slice(s.lastIndexOf('/') + 1)
}

function secretName(b: string): boolean {
  if (SAFE_ENV.test(b)) return false
  if (b === '.env' || b.startsWith('.env.')) return true
  if (/^.+\.(pem|key|p12|pfx)$/.test(b)) return true
  if (/^id_(rsa|ed25519|ecdsa)/.test(b)) return !b.endsWith('.pub')
  if (/^credentials.*\.json$/.test(b)) return true
  return b === '.npmrc' || b === '.pypirc' || b === '.netrc'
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
const CANON = ['.env', '.env.local', '.env.production', 'id_rsa', 'id_ed25519', 'id_ecdsa', 'x.pem', 'x.key', 'x.p12', 'x.pfx', 'credentials.json', '.npmrc', '.netrc', '.pypirc']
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
    if (cmd === 'export' && w[i + 1] === '-p') return 'export -p แสดงค่า environment ที่อาจมีความลับ'
    if (cmd === 'set' && i === w.length - 1) return 'set แสดงค่า environment ที่อาจมีความลับ'
    if (cmd === 'docker' && w[i + 1] === 'inspect') return 'docker inspect เปิดเผย environment ของ container'
    return null
  }
  return null
}

function globReason(t: string, allow: string[]): string | null {
  const b = basename(t)
  if (!/[*?[]/.test(b) || /^[*?]+$/.test(b)) return null
  let re: RegExp
  try { re = globToRegExp(b) } catch { return null }
  if (CANON.some(n => re.test(n) && !allowed(t.slice(0, t.length - b.length) + n, allow))) return `glob อาจตรงกับไฟล์ความลับ (${b})`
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
      if (/^\/proc\/[^/]+\/environ$/.test(x)) return 'reads process environment'
      if (isSecretPath(x, allow)) return `แตะไฟล์ความลับ ${basename(x)}`
      const g = globReason(x, allow)
      if (g) return g
    }
  }
  return null
}
