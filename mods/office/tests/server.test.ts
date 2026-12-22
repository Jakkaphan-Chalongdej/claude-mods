import { expect, test } from 'claude-code/testing'

const setup = (on: any, { up = false, upAfterSpawn = true, page = true } = {}) => {
  const runs: string[][] = []
  let spawned = false
  on('process.run', ($$: any, e: any) => {
    runs.push([...e.argv])
    if (e.argv.join(' ').includes('http.server')) { spawned = true; return { value: { exitCode: 0, stdout: '4242\n', stderr: '' } } }
    return { value: { exitCode: 0, stdout: '', stderr: '' } }
  })
  on('http.fetch', () => {
    const ok = up || (spawned && upAfterSpawn)
    return { value: { status: ok ? 200 : 0, ok, headers: {}, text: '' } }
  })
  on('fs.exists', () => ({ value: page }))
  on('clock.sleep', () => ({ value: undefined }))
  on('clock.every', () => ({ value: undefined }))
  on('session.start', ($$: any, e: any) => ({ cwd: e.cwd }))
  on('session.end', () => ({ sessionId: 'test' }))
  on('command.register', () => ({ value: { command: 'office' } }))
  on('command.run', () => ({}))
  return runs
}
const office = async ($: any, args = '') => {
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  return $.command.run({ command: 'office', args })
}
const spawns = (runs: string[][]) => runs.filter(r => r.join(' ').includes('http.server')).length
const opens = (runs: string[][]) => runs.filter(r => r.join(' ').includes('open "$1"')).length

test('a running server is reused and the page opens', async ($, on) => {
  const runs = setup(on, { up: true })
  const r = await office($)
  expect(spawns(runs)).toBe(0)
  expect(opens(runs)).toBe(1)
  expect(r.text).toContain('http://127.0.0.1:8765/agent-office-doraemon.html')
})

test('/office neo opens the neo page', async ($, on) => {
  const runs = setup(on, { up: true })
  const r = await office($, ' neo ')
  expect(opens(runs)).toBe(1)
  expect(runs.find(r => r.join(' ').includes('open "$1"'))!.at(-1)).toBe('http://127.0.0.1:8765/agent-office-neo.html')
  expect(r.text).toContain('agent-office-neo.html')
})

test('an unknown page name says which pages there are', async ($, on) => {
  const runs = setup(on, { up: true })
  const r = await office($, 'nope')
  expect(opens(runs)).toBe(0)
  expect(r.text).toContain('neo')
})

test('no server: start one, remember its pid, open the page, stop it when the session ends', async ($, on) => {
  const runs = setup(on)
  const r = await office($)
  expect(spawns(runs)).toBe(1)
  expect(opens(runs)).toBe(1)
  expect(r.text).toContain('เปิด server ที่ port 8765')
  await $.session.end({ reason: 'other' })
  expect(runs.some(r => r[0] === 'kill' && r[1] === '4242')).toBe(true)
})

test('no office page: say where to set officeDir and start nothing', { options: { officeDir: '/nope' } }, async ($, on) => {
  const runs = setup(on, { page: false })
  const r = await office($)
  expect(spawns(runs)).toBe(0)
  expect(r.text).toContain('/nope')
})

test('a server that never comes up: say how to start it by hand', async ($, on) => {
  const runs = setup(on, { upAfterSpawn: false })
  const r = await office($)
  expect(opens(runs)).toBe(0)
  expect(r.text).toContain('python3 -m http.server 8765')
})

test('a server the person started is never killed', async ($, on) => {
  const runs = setup(on, { up: true })
  await office($)
  await $.session.end({ reason: 'other' })
  expect(runs.some(r => r[0] === 'kill')).toBe(false)
})
