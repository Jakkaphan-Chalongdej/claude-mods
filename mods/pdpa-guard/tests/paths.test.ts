import { expect, test } from 'claude-code/testing'
import { config } from '../hooks/config'
import { bashTouchesSecrets, isSecretPath } from '../hooks/paths'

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
