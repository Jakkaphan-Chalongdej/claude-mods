import { expect, test } from 'claude-code/testing'

const runs: { argv: readonly string[]; stdin?: string }[] = []
const lines = () => runs.filter(r => r.argv.join(' ').includes('cat >>')).map(r => JSON.parse(String(r.stdin)))
const CLASSIC = ['UserPromptSubmit', 'PostToolUse', 'PostToolUseFailure', 'SubagentStart', 'SubagentStop', 'Stop', 'Notification', 'PreCompact']
const answer = (on: any, { exists = true, fail = false, toasts = [] as string[], statuses = [] as (string | undefined)[] } = {}) => {
  runs.length = 0
  // the engine's own classic event: nothing beneath the plugins in a test, so answer it plainly
  for (const name of CLASSIC) on(`classic.${name}`, () => ({}))
  on('process.run', ($$: any, e: any) => {
    if (fail) throw new Error('sh is gone')
    runs.push({ argv: e.argv, stdin: e.init?.stdin })
    return { value: { exitCode: 0, stdout: '', stderr: '' } }
  })
  on('fs.exists', () => ({ value: exists }))
  on('ui.toast', ($$: any, e: any) => { toasts.push(e.text); return { value: undefined } })
  on('ui.status', ($$: any, e: any) => { statuses.push(e.text); return { value: undefined } })
}

test('a SubagentStart becomes one feed line in <officeDir>/live/events.jsonl', { options: { officeDir: '/tmp/office dir/' } }, async ($, on) => {
  answer(on)
  await $.classic.SubagentStart({ agent_id: 'ag1', agent_type: 'Explore' })
  const r = runs.find(r => r.argv.join(' ').includes('cat >>'))!
  expect(r.argv[r.argv.length - 1]).toBe('/tmp/office dir/live/events.jsonl')
  expect(lines()[0]).toMatchObject({ hook_event_name: 'SubagentStart', agent_id: 'ag1', agent_type: 'Explore' })
})

test('a missing office folder writes nothing and warns once', { options: { officeDir: '/nope' } }, async ($, on) => {
  const toasts: string[] = []
  answer(on, { exists: false, toasts })
  await $.classic.SubagentStart({ agent_id: 'a', agent_type: 'x' })
  await $.classic.SubagentStop({ agent_id: 'a', agent_type: 'x' })
  expect(lines().length).toBe(0)
  expect(toasts.filter(t => t.includes('/nope')).length).toBe(1)
})

test('a failing shell never changes or breaks the event', async ($, on) => {
  answer(on, { fail: true })
  await expect($.classic.SubagentStart({ agent_id: 'a', agent_type: 'x' })).resolves.toBeDefined()
})
