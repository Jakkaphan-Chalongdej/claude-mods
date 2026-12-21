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
