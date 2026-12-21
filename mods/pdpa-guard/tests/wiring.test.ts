import { expect, test } from 'claude-code/testing'

const KEY = 'sk-ant-' + 'x'.repeat(30)
const registered = new WeakSet<object>()
const cur = { toasts: [] as string[], statuses: [] as any[] }
const answer = (on: any, tool: string, out: any, ran = { n: 0 }, toasts: string[] = [], statuses: any[] = []) => {
  on('tool.call', { tool }, () => { ran.n++; return out })
  if (!registered.has(on)) {
    registered.add(on)
    on('ui.toast', ($$: any, e: any) => { cur.toasts.push(e.text); return { value: undefined } })
    on('ui.status', ($$: any, e: any) => { cur.statuses.push(e.text); return { value: undefined } })
  }
  cur.toasts = toasts; cur.statuses = statuses
  return ran
}
const flush = () => new Promise(r => setTimeout(r, 20))
const text = (r: any) => JSON.stringify(r)

test('Read of a secret file is denied and never runs', async ($, on) => {
  const ran = answer(on, 'Read', { result: { type: 'text', file: { content: 'x' } } })
  const r: any = await $.tool.call({ tool: 'Read', file_path: '/p/.env' })
  expect(r.deny).toContain('pdpa-guard')
  expect(ran.n).toBe(0)
})

test('Read of .env.example passes unchanged', async ($, on) => {
  const ran = answer(on, 'Read', { result: { type: 'text', file: { content: 'A=1' } } })
  const r: any = await $.tool.call({ tool: 'Read', file_path: '/p/.env.example' })
  expect(r.isError).toBeFalsy()
  expect(text(r)).toContain('A=1')
  expect(ran.n).toBe(1)
})

test('Bash touching secrets is denied, ls passes', async ($, on) => {
  const ran = answer(on, 'Bash', { result: { stdout: 'ok', stderr: '' } })
  const bad: any = await $.tool.call({ tool: 'Bash', command: 'cat .env' })
  expect(bad.deny).toContain('pdpa-guard')
  expect(ran.n).toBe(0)
  const ok: any = await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(ok.isError).toBeFalsy()
  expect(ran.n).toBe(1)
})

test('Read result is masked and the toast has counts only', async ($, on) => {
  const toasts: string[] = [], statuses: any[] = []
  answer(on, 'Read', { result: { type: 'text', file: { content: 'ID 1103702071811 tel 0812345678' } } }, undefined, toasts, statuses)
  const r: any = await $.tool.call({ tool: 'Read', file_path: '/p/a.txt' })
  expect(text(r)).toContain('ID [TH-ID#1] tel [PHONE#1]')
  expect(text(r)).not.toContain('1103702071811')
  await flush()
  expect(toasts.length).toBe(1)
  expect(toasts[0]).toContain('2')
  expect(toasts[0]).not.toContain('1103702071811')
  expect(statuses.join()).toContain('PDPA')
})

test('Bash stdout secrets are masked', async ($, on) => {
  answer(on, 'Bash', { result: { stdout: 'TOKEN=ghp_' + 'a'.repeat(36), stderr: '' } })
  const r: any = await $.tool.call({ tool: 'Bash', command: 'echo hi' })
  expect(text(r)).toContain('TOKEN=[SECRET#1]')
  expect(text(r)).not.toContain('ghp_')
})

test('MCP-shaped results are masked', async ($, on) => {
  answer(on, 'mcp__x__y', { result: { content: [{ type: 'text', text: 'mail somchai@gmail.com' }] } })
  const r: any = await $.tool.call({ tool: 'mcp__x__y' } as any)
  expect(text(r)).toContain('[EMAIL#1]')
  expect(text(r)).not.toContain('somchai@gmail.com')
})

test('a clean result is returned unchanged', async ($, on) => {
  const toasts: string[] = []
  answer(on, 'Bash', { result: { stdout: 'all fine', stderr: '' } }, undefined, toasts)
  const r: any = await $.tool.call({ tool: 'Bash', command: 'echo' })
  expect(text(r)).toContain('all fine')
  expect(toasts.length).toBe(0)
})

test('an error result with a secret is denied with masked text', async ($, on) => {
  answer(on, 'Bash', { result: 'boom ' + KEY, text: 'boom ' + KEY, isError: true })
  const r: any = await $.tool.call({ tool: 'Bash', command: 'x' })
  expect(typeof r.deny).toBe('string')
  expect(text(r)).toContain('[SECRET#1]')
  expect(text(r)).not.toContain(KEY)
})

test('blockImages on denies a pdf', { options: { blockImages: 'on' } }, async ($, on) => {
  const ran = answer(on, 'Read', { result: { type: 'text', file: { content: 'x' } } })
  const r: any = await $.tool.call({ tool: 'Read', file_path: '/p/scan.pdf' })
  expect(r.deny).toContain('pdpa-guard')
  expect(ran.n).toBe(0)
})

test('by default an image passes intact with a toast', async ($, on) => {
  const toasts: string[] = []
  answer(on, 'Read', { result: { type: 'image', file: { base64: 'AAAA', type: 'image/png' } } }, undefined, toasts)
  const r: any = await $.tool.call({ tool: 'Read', file_path: '/p/a.png' })
  expect(text(r)).toContain('AAAA')
  await flush()
  expect(toasts.join()).toContain('ภาพ')
})

test('a guard that throws denies with the exact guard-failed text', async ($, on) => {
  const ran = answer(on, 'Read', { result: { type: 'text', file: { content: 'x' } } })
  // file_path undefined makes the rule throw for certain
  const r: any = await $.tool.call({ tool: 'Read', file_path: undefined as any })
  expect(r.deny).toBe('pdpa-guard: ตรวจไม่สำเร็จ จึงบล็อกไว้ก่อน')
  expect(ran.n).toBe(0)
})

test('masking that throws after the tool ran withholds the result', async ($, on) => {
  const SECRET = 'ghp_' + 'b'.repeat(36)
  const cyc: any = { text: 'TOKEN=' + SECRET }
  cyc.self = cyc
  answer(on, 'Bash', { result: cyc })
  const r: any = await $.tool.call({ tool: 'Bash', command: 'echo' })
  expect(r.deny).toContain('ซ่อนข้อมูลไม่สำเร็จ')
  expect(String(r.deny)).not.toContain(SECRET)
})

test('Edit, Write, NotebookEdit and Grep on a secret path are denied', async ($, on) => {
  const ran = { n: 0 }
  for (const tool of ['Edit', 'Write', 'NotebookEdit', 'Grep']) answer(on, tool, { result: 'x' }, ran)
  const cases: any[] = [
    { tool: 'Edit', file_path: '/p/.env' },
    { tool: 'Write', file_path: '/p/.env' },
    { tool: 'NotebookEdit', notebook_path: '/p/.env' },
    { tool: 'Grep', path: '/p/.env' },
    { tool: 'Grep', glob: '/p/.env' },
  ]
  for (const c of cases) {
    const r: any = await $.tool.call(c)
    expect([c, r.deny?.includes('pdpa-guard')]).toEqual([c, true])
  }
  expect(ran.n).toBe(0)
})


// the file on disk as $.fs sees it: null is a missing file
const disk = (on: any, files: Record<string, string | null>, reads: string[] = []) => {
  on('fs.exists', ($$: any, e: any) => ({ value: typeof files[e.path] === 'string' }))
  on('fs.read', ($$: any, e: any) => {
    reads.push(e.path)
    const t = files[e.path]
    if (typeof t !== 'string') throw new Error(`fs.read ${e.path} failed: ENOENT`)
    return { value: t }
  })
  return reads
}

test('writing a masked label back to disk is denied', async ($, on) => {
  const ran = { n: 0 }
  for (const tool of ['Write', 'Edit', 'NotebookEdit']) answer(on, tool, { result: 'ok' }, ran)
  disk(on, { '/p/a.txt': 'mail somchai here', '/p/n.ipynb': '{}' })
  const cases: any[] = [
    { tool: 'Write', file_path: '/p/new.txt', content: 'to [EMAIL#1]' },
    { tool: 'Write', file_path: '/p/a.txt', content: 'id [TH-ID#2]' },
    { tool: 'Edit', file_path: '/p/a.txt', old_string: 'somchai', new_string: '[EMAIL#1]' },
    { tool: 'NotebookEdit', notebook_path: '/p/n.ipynb', new_source: 'k = "[SECRET#1]"' },
  ]
  for (const c of cases) {
    const r: any = await $.tool.call(c)
    expect([c, typeof r.deny === 'string' && r.deny.startsWith('pdpa-guard:') && /[\u0E00-\u0E7F]/.test(r.deny)]).toEqual([c, true])
  }
  expect(ran.n).toBe(0)
  const r: any = await $.tool.call({ tool: 'Write', file_path: '/p/new.txt', content: 'to [EMAIL#1]' })
  expect(r.deny).toContain('[EMAIL#1]')
})

test('a label already in the file on disk, or no label at all, may be written', async ($, on) => {
  const ran = { n: 0 }
  for (const tool of ['Write', 'Edit', 'NotebookEdit']) answer(on, tool, { result: 'ok' }, ran)
  const reads = disk(on, { '/p/doc.md': 'the label [EMAIL#1] is shown like this', '/p/n.ipynb': '{"src": "[BANK#3]"}' })
  const ok: any[] = [
    { tool: 'Edit', file_path: '/p/doc.md', old_string: 'shown', new_string: 'shown: [EMAIL#1]' },
    { tool: 'Write', file_path: '/p/doc.md', content: 'the label [EMAIL#1] stays' },
    { tool: 'NotebookEdit', notebook_path: '/p/n.ipynb', new_source: '[BANK#3]' },
  ]
  for (const c of ok) {
    const r: any = await $.tool.call(c)
    expect([c, r.deny ?? r.isError ?? false]).toEqual([c, false])
  }
  expect(ran.n).toBe(3)
  reads.length = 0
  const plain: any = await $.tool.call({ tool: 'Write', file_path: '/p/x.txt', content: 'no labels [x#1]' })
  expect(plain.deny).toBeUndefined()
  expect(reads.length).toBe(0)
  expect(ran.n).toBe(4)
})

test('Grep with a glob that matches secret files is denied', async ($, on) => {
  const ran = answer(on, 'Grep', { result: 'x' })
  for (const glob of ['.env*', '**/.env*', '*.{pem,key}']) {
    const r: any = await $.tool.call({ tool: 'Grep', pattern: 'KEY', glob } as any)
    expect([glob, r.deny?.includes('pdpa-guard')]).toEqual([glob, true])
  }
  expect(ran.n).toBe(0)
  const ok: any = await $.tool.call({ tool: 'Grep', pattern: 'KEY', glob: '*.ts' } as any)
  expect(ok.deny).toBeUndefined()
  expect(ran.n).toBe(1)
})

test('allowPaths lets a fixture .env be read', { options: { allowPaths: 'fixtures/**' } }, async ($, on) => {
  const ran = answer(on, 'Read', { result: { type: 'text', file: { content: 'A=1' } } })
  const r: any = await $.tool.call({ tool: 'Read', file_path: '/p/fixtures/.env' })
  expect(r.deny).toBeUndefined()
  expect(ran.n).toBe(1)
  const other: any = await $.tool.call({ tool: 'Read', file_path: '/p/other/.env' })
  expect(other.deny).toContain('pdpa-guard')
  expect(ran.n).toBe(1)
})

test('maskEmail off leaves emails in results', { options: { maskEmail: 'off' } }, async ($, on) => {
  answer(on, 'mcp__x__y', { result: { content: [{ type: 'text', text: 'mail somchai@gmail.com tel 0812345678' }] } })
  const r: any = await $.tool.call({ tool: 'mcp__x__y' } as any)
  expect(text(r)).toContain('somchai@gmail.com')
  expect(text(r)).toContain('[PHONE#1]')
})

test('a file that cannot be read for the label check denies with the guard-failed text', async ($, on) => {
  const ran = answer(on, 'Write', { result: 'ok' })
  on('fs.exists', () => ({ value: true }))
  on('fs.read', () => { throw new Error('over 4 MiB') })
  const r: any = await $.tool.call({ tool: 'Write', file_path: '/p/big.txt', content: '[PHONE#1]' })
  expect(r.deny).toBe('pdpa-guard: ตรวจไม่สำเร็จ จึงบล็อกไว้ก่อน')
  expect(ran.n).toBe(0)
})

test('session start shows the shield in the status line before anything is masked', async ($, on) => {
  const statuses: any[] = []
  answer(on, 'Read', { result: { type: 'text', file: { content: 'x' } } }, undefined, [], statuses)
  on('session.start', ($$: any, e: any) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect(statuses).toEqual(['🛡 PDPA'])
})

test('session start after masking keeps the session count on the shield', async ($, on) => {
  const statuses: any[] = []
  answer(on, 'Read', { result: { type: 'text', file: { content: 'tel 0812345678' } } }, undefined, [], statuses)
  on('session.start', ($$: any, e: any) => ({ cwd: e.cwd }))
  await $.tool.call({ tool: 'Read', file_path: '/p/cv.txt' })
  await flush()
  statuses.length = 0
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect(statuses).toEqual(['🛡 PDPA ซ่อนแล้ว 1'])
})
