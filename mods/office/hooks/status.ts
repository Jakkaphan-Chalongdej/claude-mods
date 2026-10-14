// A small copy of the office's own bookkeeping, enough to say who is doing what in one status line.
import type { Crew, Job } from '../types'

import { EMPTY } from './state'

export const IDLE_MS = 5000
const MAX_LEN = 60
const CIRCLED = ['', '②', '③']
const AGENT_MSG = /^\s*<(agent-message|task-notification|system-reminder|local-command|command-)/

const baseOf = (type: unknown) => {
  const t = String(type || '').toLowerCase()
  return /explore|search|research/.test(t) ? 'Explore' : /plan|architect/.test(t) ? 'Plan'
    : /test|qa/.test(t) ? 'tester' : /review|security|audit/.test(t) ? 'reviewer' : 'general'
}
// the first free body of that character: itself, then ②, then ③ (which takes any overflow)
const bodyFor = (jobs: Job[], base: string) => {
  const taken = new Set(jobs.map(j => j.body))
  return [0, 1, 2].map(i => base + CIRCLED[i]).find(b => !taken.has(b)) ?? base + '③'
}
const toolLabel = (n: string) => n.replace(/^mcp__[^_]+(?:_[^_]+)*?__/, '')

// the room a tool belongs in, as the office page decides it (deptForTool), shown as its glyph
export function glyphFor(tool: string, command = ''): string {
  if (/^(Read|Grep|Glob|LS|WebFetch|WebSearch|NotebookRead)$/.test(tool) || /^mcp__.*(search|read|fetch|get|list|query)/i.test(tool)) return '⌕'
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) return '✎'
  if (/^(TodoWrite|TaskCreate|TaskUpdate|ExitPlanMode|EnterPlanMode)$/.test(tool)) return '▦'
  if (tool === 'Bash' && /\b(test|jest|vitest|pytest|mocha|e2e|playwright|cypress|tsc|lint|eslint|check)\b/i.test(command)) return '▶'
  if (tool === 'Bash' && /\bgit (diff|log|show|blame)\b/.test(command)) return '✓'
  return '◆'
}

export function step(c: Crew, e: Record<string, unknown>, now: number): Crew {
  const name = String(e.hook_event_name || ''), agentId = e.agent_id ? String(e.agent_id) : null
  const input = (e.tool_input && typeof e.tool_input === 'object' ? e.tool_input : {}) as Record<string, unknown>
  let n: Crew = { ...c }
  if (name !== 'Notification') n.waiting = false
  if (name === 'UserPromptSubmit') return AGENT_MSG.test(String(e.prompt || '')) ? n : { ...EMPTY }
  if (name === 'Notification') {
    const perm = e.notification_type ? e.notification_type === 'permission_prompt' : /permission/i.test(String(e.message || ''))
    return perm ? { ...n, waiting: true } : n
  }
  if (name === 'PreToolUse' && e.tool_name === 'Agent' && !agentId) {
    const type = String(input.subagent_type || 'general-purpose'), body = bodyFor(n.jobs, baseOf(type))
    n = { ...n, jobs: [...n.jobs, { use: String(e.tool_use_id || body + now), body, type, agentId: null }], last: { who: 'main', glyph: '◆', tool: `สั่ง ${body}` } }
  } else if (name === 'SubagentStart' && agentId) {
    const i = n.jobs.findIndex(j => !j.agentId && j.type === e.agent_type)
    const k = i < 0 ? n.jobs.findIndex(j => !j.agentId) : i
    if (k >= 0) n = { ...n, jobs: n.jobs.map((j, x) => (x === k ? { ...j, agentId } : j)) }
  } else if (name === 'PreToolUse' || name === 'PostToolUseFailure') {
    const who = agentId ? (n.jobs.find(j => j.agentId === agentId)?.body ?? baseOf(e.agent_type)) : 'main'
    const tool = String(e.tool_name || '')
    n = { ...n, last: { who, glyph: name === 'PostToolUseFailure' ? '✕' : glyphFor(tool, String(input.command || '')), tool: toolLabel(tool) } }
  } else if (name === 'SubagentStop' && agentId) {
    n = { ...n, jobs: n.jobs.filter(j => j.agentId !== agentId) }
  } else if (name === 'Stop' && !agentId) {
    n = { ...n, stopped: true }
  }
  n.idleSince = n.stopped && !n.jobs.length ? (c.idleSince ?? now) : null
  return n
}

export function statusText(c: Crew): string | undefined {
  if (!c.last && !c.jobs.length && !c.waiting) return undefined
  const core = c.last ? `${c.last.who} ${c.last.glyph} ${c.last.tool}` : 'main'
  const text = (c.waiting ? '🔔 รออนุมัติ · ' : '🏢 ') + core + (c.jobs.length ? ` · ${c.jobs.length} คนทำงาน` : '')
  const cs = Array.from(text)
  return cs.length > MAX_LEN ? cs.slice(0, MAX_LEN - 1).join('') + '…' : text
}
