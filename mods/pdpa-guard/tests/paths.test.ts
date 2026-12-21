import { expect, test } from 'claude-code/testing'
import { config } from '../hooks/config'
import { bashTouchesSecrets, globTouchesSecrets, isSecretPath } from '../hooks/paths'

test('isSecretPath flags secret files', async () => {
  for (const p of ['/a/.env', '.env.local', 'config/.env.production', '~/.ssh/id_rsa', 'server.pem', 'credentials.json', 'credentials-prod.json', '.npmrc'])
    expect([p, isSecretPath(p, [])]).toEqual([p, true])
})

test('isSecretPath passes safe files', async () => {
  for (const p of ['.env.example', '.env.sample', '.env.template', 'id_rsa.pub', 'env.ts', 'src/environment.ts', 'README.md'])
    expect([p, isSecretPath(p, [])]).toEqual([p, false])
})

test('allow globs override', async () => {
  expect(isSecretPath('fixtures/.env.test', ['fixtures/**'])).toBe(false)
  expect(isSecretPath('other/.env.test', ['fixtures/**'])).toBe(true)
})

test('bashTouchesSecrets flags', async () => {
  for (const c of ['cat .env', 'cat ./config/.env.local', 'grep KEY .env', 'source .env', 'less "$HOME/.ssh/id_rsa"', 'env', 'printenv AWS_SECRET', 'docker inspect web', 'cat /proc/1/environ'])
    expect([c, typeof bashTouchesSecrets(c, [])]).toEqual([c, 'string'])
})

test('bashTouchesSecrets passes', async () => {
  for (const c of ['cat .env.example', 'ls -la', 'npm run env:check', 'echo setup', 'git status'])
    expect([c, bashTouchesSecrets(c, [])]).toEqual([c, null])
})

test('config', async () => {
  expect(config({})).toEqual({ maskEmail: true, blockImages: false, allowPaths: [] })
  expect(config({ allowPaths: ' a/**, ,b ', blockImages: 'on', maskEmail: 'off' })).toEqual({ maskEmail: false, blockImages: true, allowPaths: ['a/**', 'b'] })
})

test('regression: command-word bypasses', async () => {
  for (const c of ['sudo env', 'FOO=1 env', '/usr/bin/env', 'echo `env`', 'command env', 'time env', 'exec env', 'ls | xargs env', 'xargs printenv', 'sudo docker inspect x', 'FOO=1 export -p', 'echo $(env)', 'env -0', 'env -u X', 'env FOO=1'])
    expect([c, typeof bashTouchesSecrets(c, [])]).toEqual([c, 'string'])
})

test('regression: glob and escape bypasses', async () => {
  for (const c of ['cat .env*', 'cat .e?v', 'cat \\.env', 'cat .env\\', 'cat id_*', 'cat *.pem'])
    expect([c, typeof bashTouchesSecrets(c, [])]).toEqual([c, 'string'])
})

test('regression: --opt=path', async () => {
  expect(typeof bashTouchesSecrets('docker run --env-file=.env x', [])).toBe('string')
})

test('regression: .. traversal vs allow', async () => {
  expect(isSecretPath('fixtures/../.env', ['fixtures/**'])).toBe(true)
  expect(isSecretPath('fixtures/a/../.env.test', ['fixtures/**'])).toBe(false)
  expect(isSecretPath('a/x/b/.env', ['a/**/b/.env'])).toBe(false)
  expect(isSecretPath('a/b/.env', ['a/**/b/.env'])).toBe(false)
})

test('regression: false positives pass', async () => {
  for (const c of ['jq .key package.json', 'env FOO=1 npm test', 'env -u X npm test', 'cat .env.local.example', 'ls *.ts', 'rm *'])
    expect([c, bashTouchesSecrets(c, [])]).toEqual([c, null])
  expect(isSecretPath('.key', [])).toBe(false)
  expect(isSecretPath('api.key', [])).toBe(true)
  expect(isSecretPath('.env.local.example', [])).toBe(false)
})

test('regression: case aliases are secret (macOS disks ignore case)', async () => {
  for (const p of ['.ENV', '.Env.local', 'ID_RSA', 'Credentials.json', '/a/.ENV.PRODUCTION'])
    expect([p, isSecretPath(p, [])]).toEqual([p, true])
  expect(typeof bashTouchesSecrets('cat .ENV', [])).toBe('string')
  for (const p of ['.ENV.EXAMPLE', '.Env.Sample', 'ID_RSA.PUB'])
    expect([p, isSecretPath(p, [])]).toEqual([p, false])
})

test('regression: every Bash deny reason is Thai', async () => {
  const cmds = ['cat .env', 'env', 'printenv', 'export -p', 'export', 'set', 'docker inspect x', 'cat /proc/1/environ', 'cat .env*']
  for (const c of cmds) {
    const r = bashTouchesSecrets(c, [])
    expect([c, typeof r === 'string' && /[\u0E00-\u0E7F]/.test(r)]).toEqual([c, true])
  }
})

test('regression: more secret files', async () => {
  for (const p of ['~/.aws/credentials', 'credentials', '.git-credentials', '/h/.envrc', '.pgpass', 'CREDENTIALS'])
    expect([p, isSecretPath(p, [])]).toEqual([p, true])
  for (const c of ['cat ~/.aws/credentials', 'cat .git-credentials', 'cat .envrc', 'cat ~/.pgpass'])
    expect([c, typeof bashTouchesSecrets(c, [])]).toEqual([c, 'string'])
  for (const p of ['credentials.ts', 'src/credentials/index.ts', 'credentials.md'])
    expect([p, isSecretPath(p, [])]).toEqual([p, false])
})

test('regression: bare export prints the environment', async () => {
  for (const c of ['export', 'FOO=1 export', 'ls; export', 'sudo export'])
    expect([c, typeof bashTouchesSecrets(c, [])]).toEqual([c, 'string'])
  for (const c of ['export FOO=1', 'export PATH=$PATH:/x'])
    expect([c, bashTouchesSecrets(c, [])]).toEqual([c, null])
})

test('globTouchesSecrets: the glob test Bash uses', async () => {
  for (const g of ['.env*', '**/.env*', '*.pem', 'id_*', '.ENV*', '/p/.env*', '.git-cred*', '.envr?'])
    expect([g, typeof globTouchesSecrets(g, [])]).toEqual([g, 'string'])
  for (const g of ['*.ts', '**/*.md', 'src/**', '*', '.env.example'])
    expect([g, globTouchesSecrets(g, [])]).toEqual([g, null])
  expect(globTouchesSecrets('fixtures/.env*', ['fixtures/**'])).toBe(null)
})

test('regression: brace globs that name a secret file', async () => {
  for (const c of ['cat .{env,x}', 'cat {a,.env}', 'cat *.{pem,txt}'])
    expect([c, typeof bashTouchesSecrets(c, [])]).toEqual([c, 'string'])
  expect(typeof globTouchesSecrets('**/*.{pem,key}', [])).toBe('string')
  expect(globTouchesSecrets('*.{ts,tsx}', [])).toBe(null)
  expect(bashTouchesSecrets('echo {a,b}', [])).toBe(null)
})
