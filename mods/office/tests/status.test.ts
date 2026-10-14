import { expect, test } from 'claude-code/testing'

import { EMPTY } from '../hooks/state'
import { statusText, step } from '../hooks/status'

const run = (events: Record<string, unknown>[]) => events.reduce((c, e, i) => step(c, e, i * 1000), EMPTY)
const dispatch = (use: string, type = 'general-purpose') => ({ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_use_id: use, tool_input: { subagent_type: type, description: 'งาน' } })
const start = (id: string, type = 'general-purpose') => ({ hook_event_name: 'SubagentStart', agent_id: id, agent_type: type })

test('three generals: the third works as general③', async () => {
  const c = run([{ hook_event_name: 'UserPromptSubmit', prompt: 'แก้' }, dispatch('u1'), start('a1'), dispatch('u2'), start('a2'), dispatch('u3'), start('a3'),
    { hook_event_name: 'PreToolUse', agent_id: 'a3', agent_type: 'general-purpose', tool_name: 'Edit', tool_input: { file_path: '/p/x.ts' } }])
  expect(statusText(c)).toBe('🏢 general③ ✎ Edit · 3 คนทำงาน')
})

test('explorers get their own name and the search glyph', async () => {
  const c = run([dispatch('u1', 'Explore'), start('a1', 'Explore'), { hook_event_name: 'PreToolUse', agent_id: 'a1', agent_type: 'Explore', tool_name: 'Grep', tool_input: { pattern: 'x' } }])
  expect(statusText(c)).toBe('🏢 Explore ⌕ Grep · 1 คนทำงาน')
})

test('main alone: no head count, test commands get the test glyph', async () => {
  const c = run([{ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'npm test' } }])
  expect(statusText(c)).toBe('🏢 main ▶ Bash')
})

test('a permission prompt shows the bell until the next event', async () => {
  let c = run([{ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'rm -rf build' } },
    { hook_event_name: 'Notification', notification_type: 'permission_prompt', message: 'Claude needs your permission to use Bash' }])
  expect(statusText(c)).toBe('🔔 รออนุมัติ · main ◆ Bash')
  c = step(c, { hook_event_name: 'PostToolUse', tool_name: 'Bash' }, 9000)
  expect(statusText(c)!.startsWith('🏢')).toBe(true)
  c = step(c, { hook_event_name: 'Notification', notification_type: 'idle_prompt', message: 'waiting' }, 9500)
  expect(statusText(c)!.startsWith('🏢')).toBe(true)
})

test('stop with nobody left marks the crew idle; a subagent still working keeps it busy', async () => {
  let c = run([dispatch('u1'), start('a1'), { hook_event_name: 'Stop' }])
  expect(c.idleSince).toBe(null)
  c = step(c, { hook_event_name: 'SubagentStop', agent_id: 'a1', agent_type: 'general-purpose' }, 7000)
  expect(c.idleSince).toBe(7000)
  c = step(c, { hook_event_name: 'UserPromptSubmit', prompt: 'ต่อ' }, 8000)
  expect(c.idleSince).toBe(null)
  expect(c.jobs.length).toBe(0)
})

test('an agent message is not a new prompt', async () => {
  const c = run([dispatch('u1'), start('a1'), { hook_event_name: 'UserPromptSubmit', prompt: '<agent-message from="x">done</agent-message>' }])
  expect(c.jobs.length).toBe(1)
})

test('the text is cut to 60 characters', async () => {
  const c = run([{ hook_event_name: 'PreToolUse', tool_name: 'mcp__server__' + 'a'.repeat(80) }])
  expect(Array.from(statusText(c)!).length).toBe(60)
})
