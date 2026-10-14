export type Job = { use: string; body: string; type: string; agentId: string | null }
export type Crew = {
  jobs: Job[]
  last: { who: string; glyph: string; tool: string } | null
  waiting: boolean
  stopped: boolean
  idleSince: number | null
}

declare module 'claude-code' {
  interface PluginState {
    office: { crew: Crew; shown: string | null; serverPid: number | null; warned: boolean; written: number }
  }
}
