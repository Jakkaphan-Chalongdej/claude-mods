const SAFE_ENV = /^\.env\.(example|sample|template)$/

function basename(p: string): string {
  const s = p.replace(/\/+$/, '')
  return s.slice(s.lastIndexOf('/') + 1)
}

function secretName(b: string): boolean {
  if (SAFE_ENV.test(b)) return false
  if (b === '.env' || b.startsWith('.env.')) return true
  if (/\.(pem|key|p12|pfx)$/.test(b)) return true
  if (/^id_(rsa|ed25519|ecdsa)/.test(b)) return !b.endsWith('.pub')
  if (/^credentials.*\.json$/.test(b)) return true
  return b === '.npmrc' || b === '.pypirc' || b === '.netrc'
}

function globToRegExp(glob: string): RegExp {
  let re = ''
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]
    if (c === '*') {
      if (glob[i + 1] === '*') { re += '.*'; i++; if (glob[i + 1] === '/') i++ } else re += '[^/]*'
    } else if (c === '?') re += '[^/]'
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  }
  return new RegExp('^' + re + '$')
}

function allowed(path: string, allow: string[]): boolean {
  const p = path.replace(/^\.\//, '')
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

export function bashTouchesSecrets(command: string, allow: string[]): string | null {
  for (const seg of command.split(/[;|&()\n]+/)) {
    const w = seg.trim().split(/\s+/).map(t => t.replace(/["'`]/g, ''))
    if (w[0] === 'env' || w[0] === 'printenv') return `${w[0]} prints environment secrets`
    if (w[0] === 'export' && w[1] === '-p') return 'export -p prints environment secrets'
    if (w[0] === 'set' && w.length === 1) return 'bare set prints environment secrets'
    if (w[0] === 'docker' && w[1] === 'inspect') return 'docker inspect exposes container env'
  }
  for (const raw of command.split(SEP)) {
    const t = raw.replace(/["'`]/g, '')
    if (!t) continue
    if (/^\/proc\/[^/]+\/environ$/.test(t)) return 'reads process environment'
    if (isSecretPath(t, allow)) return `touches secret file ${basename(t)}`
  }
  return null
}
