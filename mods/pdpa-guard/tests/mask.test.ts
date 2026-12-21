import { expect, test } from 'claude-code/testing'
import { config } from '../hooks/config'
import { Labeler, thaiIdValid } from '../hooks/detect'
import { maskDeep, maskText } from '../hooks/mask'

const cfg = config({})
const mask = (s: string, c = cfg) => maskText(s, c, new Labeler())

test('thaiIdValid checksum', async () => {
  expect(thaiIdValid('1103702071811')).toBe(true)
  expect(thaiIdValid('3109900123453')).toBe(true)
  expect(thaiIdValid('1103702071812')).toBe(false)
})

test('TH-ID masking', async () => {
  expect(mask('เลขบัตร 1103702071811')).toBe('เลขบัตร [TH-ID#1]')
  expect(mask('id 1-1037-02071-81-1 ok')).toBe('id [TH-ID#1] ok')
  expect(mask('id 1 1037 02071 81 1 ok')).toBe('id [TH-ID#1] ok')
  expect(mask('1103702071812')).toBe('1103702071812')
  expect(mask('41037020718119999')).toBe('41037020718119999')
})

test('labels are stable per value', async () => {
  expect(mask('1103702071811 3109900123453')).toBe('[TH-ID#1] [TH-ID#2]')
  expect(mask('1103702071811 and 1103702071811')).toBe('[TH-ID#1] and [TH-ID#1]')
})

test('PHONE masking', async () => {
  for (const p of ['081-234-5678', '0812345678', '+66 81 234 5678']) expect(mask(`tel ${p}`)).toBe('tel [PHONE#1]')
  expect(mask('02-123-4567')).toContain('[PHONE#')
  expect(mask('version 1.0812345678')).toBe('version 1.0812345678')
})

test('EMAIL masking', async () => {
  expect(mask('somchai@gmail.com')).toBe('[EMAIL#1]')
  expect(mask('somchai@gmail.com', { ...cfg, maskEmail: false })).toBe('somchai@gmail.com')
  expect(mask('dev@example.com')).toBe('dev@example.com')
  expect(mask('noreply@anthropic.com')).toBe('noreply@anthropic.com')
})

test('BANK masking', async () => {
  expect(mask('บัญชี กสิกร 123-4-56789-0')).toContain('[BANK#1]')
  expect(mask('123-4-56789-0')).toBe('123-4-56789-0')
})

test('SECRET masking', async () => {
  expect(mask('API_KEY=abc123def456')).toBe('API_KEY=[SECRET#1]')
  expect(mask('API_KEY=')).toBe('API_KEY=')
  expect(mask('API_KEY=changeme')).toBe('API_KEY=changeme')
  expect(mask('{"password": "hunter2"}')).toBe('{"password": "[SECRET#1]"}')
  expect(mask('k sk-ant-' + 'a'.repeat(30))).toBe('k [SECRET#1]')
  expect(mask('-----BEGIN RSA PRIVATE KEY-----\nabc\ndef\n-----END RSA PRIVATE KEY-----')).toBe('[SECRET#1]')
  expect(mask('x ghp_' + 'A'.repeat(36))).toBe('x [SECRET#1]')
})

test('maskDeep masks strings, keeps other fields', async () => {
  const input = Object.freeze({ type: 'text', file: Object.freeze({ content: 'tel 0812345678', numLines: 1 }) })
  const r = maskDeep(input, cfg) as { value: any; counts: any; images: number }
  expect(r.value.file.content).toBe('tel [PHONE#1]')
  expect(r.value.file.numLines).toBe(1)
  expect(r.counts.PHONE).toBe(1)
  expect(input.file.content).toBe('tel 0812345678')
})

test('maskDeep skips image base64', async () => {
  const b = 'AKIA' + 'A'.repeat(16)
  const r = maskDeep({ type: 'image', file: { base64: b } }, cfg) as { value: any; images: number }
  expect(r.value.file.base64).toBe(b)
  expect(r.images).toBe(1)
})

test('performance on 1MB digit run', async () => {
  const t = Date.now()
  mask('9'.repeat(1_000_000) + ' a@b.co')
  expect(Date.now() - t).toBeLessThan(1000)
})

test('regression: NAMED linear on pathological names', async () => {
  for (const s of ['TOKEN'.repeat(200000), 'password-'.repeat(100000)]) {
    const t = Date.now()
    mask(s)
    expect(Date.now() - t).toBeLessThan(1000)
  }
})

test('regression: truncated and huge PEM masked', async () => {
  expect(mask('-----BEGIN RSA PRIVATE KEY-----\nMIIEabc\nxyz')).toBe('[SECRET#1]')
  const big = '-----BEGIN PRIVATE KEY-----\n' + 'A'.repeat(30000) + '\n-----END PRIVATE KEY-----'
  expect(mask(big)).toBe('[SECRET#1]')
})

test('regression: BANK keywords respect word boundaries', async () => {
  expect(mask('maybay 1234567890')).toBe('maybay 1234567890')
  expect(mask('BAYONET 1234567890')).toBe('BAYONET 1234567890')
  expect(mask('KBank 123-4-56789-0')).toContain('[BANK#1]')
  expect(mask('SCB: 1234567890')).toContain('[BANK#1]')
})

test('Bearer tokens masked', async () => {
  expect(mask('Authorization: Bearer abcdefghijklmnopqrstuvwxyz123')).toBe('Authorization: Bearer [SECRET#1]')
  expect(mask('Bearer short')).toBe('Bearer short')
})

test('regression: NAMED does not cross newlines', async () => {
  expect(mask('API_KEY=\nDB_PASSWORD=\n')).toBe('API_KEY=\nDB_PASSWORD=\n')
  expect(mask('API_KEY=\nfoo')).toBe('API_KEY=\nfoo')
  expect(mask('API_KEY = abc123def456')).toBe('API_KEY = [SECRET#1]')
})

test('regression: NAMED leaves ordinary source code untouched', async () => {
  for (const s of [
    'password: string',
    'max_tokens: 1024',
    'const token = req.headers.authorization',
    'if (password === input)',
    'const secretDeny = (p: string)',
    'buffer.tokens : null',
    'TOKEN_LIMIT=4096',
    // lines of this mod's own source, which is ordinary code
    "const secretDeny = (p: string) => ({ deny: `pdpa-guard: ${p} เป็นไฟล์ความลับ` })",
    '  password: string;\n  token?: undefined',
    'API_TOKEN=process.env.API_TOKEN',
    'secret_key = os.environ["SECRET_KEY"]',
    'TOKEN = getToken()',
  ])
    expect([s, mask(s)]).toEqual([s, s])
})

test('regression: NAMED still masks real KEY=value and key: value lines', async () => {
  expect(mask('API_KEY=abc123def456')).toBe('API_KEY=[SECRET#1]')
  expect(mask('export DB_PASSWORD=hunter2hunter2')).toBe('export DB_PASSWORD=[SECRET#1]')
  expect(mask('DB_PASSWORD="hunter2 x"')).toBe('DB_PASSWORD="[SECRET#1]"')
  expect(mask('"api_key": "abc123def456"')).toBe('"api_key": "[SECRET#1]"')
  expect(mask('api_key: abc123def456')).toBe('api_key: [SECRET#1]')
  expect(mask("  secret_token: 'xyz789xyz789'")).toBe("  secret_token: '[SECRET#1]'")
  expect(mask('a=1\nAPI_KEY=abc123def456\n')).toBe('a=1\nAPI_KEY=[SECRET#1]\n')
})

test('regression: NAMED linear on long indented lines', async () => {
  for (const s of [' '.repeat(1_000_000) + 'x', ('  TOKEN' + ' '.repeat(50)).repeat(20000), '"token"'.repeat(150000)]) {
    const t = Date.now()
    mask(s)
    expect(Date.now() - t).toBeLessThan(1000)
  }
})

test('regression: base64 payloads are opaque and counted as images', async () => {
  const P = 'QUJD0812345678QUJD'
  const shapes: unknown[] = [
    { type: 'parts', file: { pages: [{ base64: P }] } },
    { content: [{ type: 'image', data: P, mimeType: 'image/png' }] },
    { type: 'notebook', file: { cells: [{ outputs: [{ data: { 'image/png': P, 'text/plain': 'tel 0812345678' } }] }] } },
  ]
  for (const v of shapes) {
    const r = maskDeep(v, cfg) as { value: unknown; images: number }
    expect([v, JSON.stringify(r.value).includes(P)]).toEqual([v, true])
    expect([v, r.images >= 1]).toEqual([v, true])
  }
  const nb = maskDeep(shapes[2], cfg) as { value: any }
  expect(JSON.stringify(nb.value)).toContain('tel [PHONE#1]')
})

test('regression: EMAIL leaves package versions and git remotes alone', async () => {
  for (const s of ['react@18.2.0', 'claude-code@2.1.353', 'git@github.com:org/repo.git'])
    expect([s, mask(s)]).toEqual([s, s])
  expect(mask('somchai.test@gmail.com')).toBe('[EMAIL#1]')
  expect(mask('a.b@company.co.th')).toBe('[EMAIL#1]')
  expect(mask('mail a.b@company.co.th.')).toBe('mail [EMAIL#1].')
})

test('regression: more phone and key formats', async () => {
  expect(mask('tel 08-1234-5678')).toBe('tel [PHONE#1]')
  expect(mask('tel 0-2123-4567')).toBe('tel [PHONE#1]')
  for (const k of ['sk-proj-' + 'Ab_-'.repeat(10), 'sk_live_' + 'a1B2'.repeat(6), 'rk_live_' + 'a1B2'.repeat(6)])
    expect([k, mask('k ' + k)]).toEqual([k, 'k [SECRET#1]'])
  expect(mask('task-runner-config-file-name')).toBe('task-runner-config-file-name')
})

test('regression: BANK keyword precision', async () => {
  expect(mask('กรุงเทพ โทร 0812345678')).toBe('กรุงเทพ โทร [PHONE#1]')
  expect(mask('account_id: 123456789012')).toBe('account_id: 123456789012')
  expect(mask('ธนาคารกรุงเทพ 123-4-56789-0')).toContain('[BANK#1]')
  expect(mask('BBL 123-4-56789-0')).toContain('[BANK#1]')
  expect(mask('account 1234567890')).toContain('[BANK#1]')
})

test('performance: new phone and key shapes on long runs', async () => {
  for (const s of ['0-'.repeat(500000), 'sk-'.repeat(300000), 'sk_live_'.repeat(100000), 'a@'.repeat(500000) + 'b', 'a.'.repeat(500000) + '@b']) {
    const t = Date.now()
    mask(s)
    expect(Date.now() - t).toBeLessThan(1000)
  }
})
