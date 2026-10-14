// One classic hook event → the line the office page reads: the same fields, cut the same way, as
// tools/office-hook.py wrote them (paths keep their file name, everything else keeps its start).
const TOOL_FIELDS: Record<string, number> = {
  file_path: 160, path: 160, notebook_path: 160, pattern: 120, command: 160,
  description: 120, subagent_type: 60, url: 160, query: 120, isolation: 20,
}
const PATH_FIELDS = new Set(['file_path', 'path', 'notebook_path'])
const KEEP = ['hook_event_name', 'session_id', 'agent_id', 'agent_type', 'tool_name', 'tool_use_id', 'cwd', 'notification_type', 'trigger']

// lengths count code points, as Python's len() does, so an emoji is one character
export function trim(value: unknown, n: number, keepEnd = false): string {
  const s = String(value), cs = Array.from(s)
  if (cs.length <= n) return s
  return keepEnd ? '…' + cs.slice(-(n - 1)).join('') : cs.slice(0, n - 1).join('') + '…'
}

export function feedLine(e: Record<string, unknown>, ts: number): Record<string, unknown> {
  const line: Record<string, unknown> = { ts }
  for (const k of KEEP) if (e[k]) line[k] = e[k]
  if (typeof e.message === 'string' && e.message) line.message = trim(e.message, 160)
  const input = e.tool_input
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    const picked: Record<string, string> = {}
    for (const [k, n] of Object.entries(TOOL_FIELDS)) {
      const v = (input as Record<string, unknown>)[k]
      if (v) picked[k] = trim(v, n, PATH_FIELDS.has(k))
    }
    if (Object.keys(picked).length) line.input = picked
  }
  if (typeof e.prompt === 'string' && e.prompt) {
    const p = e.prompt.trim()
    line.prompt = trim(p ? p.split(/\r\n|\r|\n/)[0] : '', 200)
  }
  return line
}
