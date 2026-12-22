import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Fill } from '../types'

const fill = atom({ plugin: 'context-bar', key: 'fill' } as const, null)
const isHidden = atom({ plugin: 'context-bar', key: 'isHidden' } as const, false)
const cache = atom({ plugin: 'context-bar', key: 'cache' } as const, null)
// in $.state, not a module variable: a hot reload would lose it and freeze the countdown
const endsAt = atom({ plugin: 'context-bar', key: 'endsAt' } as const, null)

// ponytail: fixed 5-minute prompt-cache TTL; set 3_600_000 if the session uses the 1h cache
const TTL_MS = 60 * 60 * 1000

const fmt = (n: number) =>
  n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : `${n}`

const SHORT: Record<string, string> = {
  'system prompt': 'prompt',
  'system tools': 'tools',
  'mcp tools': 'mcp',
  'mcp server instructions': 'mcp instr',
  'custom agents': 'agents',
  'memory files': 'memory',
  messages: 'msgs',
  'autocompact buffer': 'buffer',
  'free space': 'free',
}

// U+FE0E keeps ☀ ☾ ♨ as text glyphs; without it some surfaces draw colour emoji
const TXT = '\uFE0E'
const ICON = { head: '❖', cat: '◆', reset: '↻', cache: `♨${TXT}` }
const LIMIT: Record<string, { name: string; icon: string }> = {
  five_hour: { name: '5 hour', icon: `☀${TXT}` },
  seven_day: { name: '7 day', icon: `☾${TXT}` },
}
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
// under a day: 2h14m; further out: the weekday it resets on
const resetIn = (at: number, now: number) => {
  const m = Math.max(0, Math.round((at - now) / 60000))
  if (m >= 1440) return DAYS[new Date(at).getDay()]
  return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}m` : `${m}m`
}
const usageTone = (p: number) => (p >= 85 ? 'error' : p >= 60 ? 'warning' : 'success')
// each meter keeps its icon's colour while all is well; the status colour shows only as a warning
const HUE = { five_hour: '#e0a943', seven_day: '#8e9cf0', cache: '#e07a5f' } as Record<string, string>
const own = (tone: string, hue: string) => (tone === 'success' ? hue : tone)
// band widths, in columns: room for every detail; below it the resets and cost go; below that one meter a row
const FULL = 84
const STACK = 60

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

async function refresh($: EngineInterface) {
  try {
    const { context, rateLimits, cost } = await $.session.usage({ breakdown: 'summary' })
    const b = context.breakdown
    const cats = (b?.categories ?? [])
      .filter(c => !c.isDeferred)
      .map(({ name, tokens, color, kind }) => ({ name, tokens, color, kind }))
    const buffer = cats.find(c => c.kind === 'buffer')
    const next: Fill | null = b
      ? {
          cats,
          total: b.totalTokens,
          window: b.rawMaxTokens,
          pct: b.percentage,
          compactAt: buffer ? b.rawMaxTokens - buffer.tokens : null,
          limits: rateLimits
            .filter(l => l.kind === 'five_hour' || l.kind === 'seven_day')
            .map(l => ({ kind: l.kind, pct: l.percentUsed, resetsAt: l.resetsAt ? Date.parse(l.resetsAt) : null })),
          cost: cost?.usd ?? null,
        }
      : null
    await update($, fill, () => next)
  } catch {
    // no usage before the session binds; the next turn.complete retries
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'context-bar',
      description: 'Show or hide the context window breakdown above the prompt',
    })
    await refresh($)
    $.clock.every(1000, async () => {
      const end = await read($, endsAt)
      if (end === null) return
      const left = Math.max(0, Math.ceil((end - (await $.clock.now())) / 1000))
      await update($, cache, () => left)
      if (left === 0) await update($, endsAt, () => null) // cold: stop redrawing every second
    })
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    await update($, endsAt, () => null)
    await update($, cache, () => 'live' as const)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const end = (await $.clock.now()) + TTL_MS
    await update($, endsAt, () => end)
    await update($, cache, () => TTL_MS / 1000)
    await refresh($)
    return next(e)
  })

  on('command.run', { command: 'context-bar' }, async $ => {
    const wasHidden = await read($, isHidden)
    await update($, isHidden, () => !wasHidden)
    if (wasHidden) await refresh($)
    return { text: wasHidden ? 'Context bar shown.' : 'Context bar hidden.' }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const f = await read($, fill)
    if (e.props.hasSurvey || f === null || (await read($, isHidden))) return next(e)

    const c = await read($, cache)
    const { Box, Text } = $.ui.resolve(e)
    // the box the band draws into (narrower than the viewport beside a docked pane)
    const width = Math.max(24, (e.props.bodyColumns ?? 80) - 2)
    const sum = f.cats.reduce((a, k) => a + k.tokens, 0) || 1
    // ponytail: fixed 70/85 thresholds, make them options if they need tuning
    const tone = f.pct >= 85 ? 'error' : f.pct >= 70 ? 'warning' : 'success'
    const cacheTone = c === 'live' || (c !== null && c > 60) ? 'success' : c === 0 ? 'error' : 'warning'

    const now = Date.now()
    const isFull = width >= FULL
    const isStacked = width < STACK
    const showDetail = isFull || isStacked
    const top = [...f.cats]
      .filter(k => k.kind !== 'free' && k.kind !== 'buffer')
      .sort((a, b) => b.tokens - a.tokens)
      .slice(0, isFull ? 3 : isStacked ? 0 : 2)
    // darker than the context bar's free space, so the meters read as separate from it
    const track = '#3a3936'

    // a one-row meter: filled and empty parts share the row by flex, so no glyph widths are counted
    const meter = (pct: number, color: string) => {
      const p = Math.max(0, Math.min(100, Math.round(pct)))
      return (
        <Box flexGrow={1} minWidth={4} height={1} overflow="hidden">
          {p > 0 && <Box flexGrow={p} height={1} backgroundColor={color} />}
          {p < 100 && <Box flexGrow={100 - p} height={1} backgroundColor={track} />}
        </Box>
      )
    }
    type Cell = { key: string; icon: string; hue: string; pct: number; value: JSX.Element[]; chars: number }
    const cells: Cell[] = f.limits.map(l => {
      const t = usageTone(l.pct)
      const reset = showDetail && l.resetsAt !== null ? ` ${ICON.reset} ${resetIn(l.resetsAt, now)}` : ''
      return {
        chars: `${Math.round(l.pct)}%`.length + reset.length,
        key: l.kind,
        icon: LIMIT[l.kind]?.icon ?? '•',
        hue: own(t, HUE[l.kind] ?? 'text'),
        pct: l.pct,
        value: [
          <Text key="pct" color={t === 'success' ? undefined : t} bold>{Math.round(l.pct)}%</Text>,
          ...(reset ? [<Text key="reset" dimColor>{reset}</Text>] : []),
        ],
      }
    })
    const costText = showDetail && f.cost !== null ? ` · $${f.cost.toFixed(2)}` : ''
    const cost = costText
      ? [<Text key="sep" color="subtle"> · </Text>, <Text key="cost" dimColor>${f.cost.toFixed(2)}</Text>]
      : []
    if (c !== null) {
      const left = c === 'live' ? 'live' : c === 0 ? 'cold' : mmss(c)
      cells.push({
        chars: left.length,
        key: 'cache',
        icon: ICON.cache,
        hue: own(cacheTone, HUE.cache),
        pct: c === 'live' ? 100 : (c / (TTL_MS / 1000)) * 100,
        value: [
          <Text key="left" color={cacheTone === 'success' ? undefined : cacheTone}>
            {left}
          </Text>,
        ],
      })
    }
    // the cost rides on the last meter: cache once a turn has run, the 7-day window before
    const last = cells[cells.length - 1]
    if (last) {
      last.value = [...last.value, ...cost]
      last.chars += costText.length
    }
    const gap = 4
    // one width for every value, so the meters line up and end together
    const valueWidth = Math.max(0, ...cells.map(k => k.chars)) + 1
    const cellWidth = isStacked ? width : Math.floor((width - gap * (cells.length - 1)) / Math.max(1, cells.length))

    return (
      <Box flexDirection="column" width={width}>
        <Box width={width} justifyContent="space-between">
          <Box>
            <Text bold>{ICON.head} {fmt(f.total)}</Text>
            <Text dimColor> / {fmt(f.window)}  </Text>
            <Text color={tone} bold>{Math.round(f.pct)}%</Text>
          </Box>
          <Box>
            {top.map((k, i) => (
              <Box key={k.name} marginLeft={i === 0 ? 0 : 2}>
                <Text color={k.color}>{ICON.cat} </Text>
                <Text dimColor>{SHORT[k.name.toLowerCase()] ?? k.name.toLowerCase()} </Text>
                <Text>{fmt(k.tokens)}</Text>
              </Box>
            ))}
          </Box>
        </Box>
        {/* colour blocks sized by flex, not by glyph count: a glyph's advance differs per surface */}
        <Box width={width} height={1} overflow="hidden">
          {[
            ...f.cats.filter(k => k.kind !== 'free' && k.kind !== 'buffer'),
            ...f.cats.filter(k => k.kind === 'free'),
            ...f.cats.filter(k => k.kind === 'buffer'),
          ]
            .filter(k => k.tokens > 0)
            .map(k => [
              // a one-cell tick where the autocompact buffer begins
              k.kind === 'buffer' ? <Box key="compact-at" width={1} height={1} backgroundColor="text" /> : null,
              <Box key={k.name} flexGrow={Math.max(1, Math.round((k.tokens / sum) * 1000))} minWidth={1} height={1} backgroundColor={k.color} />,
            ])}
        </Box>
        {cells.length > 0 && (
          // a blank row apart: two full-height bars on adjacent rows read as one block
          <Box width={width} flexDirection={isStacked ? 'column' : 'row'} columnGap={gap} marginTop={1}>
            {cells.map(k => (
              <Box key={k.key} width={cellWidth}>
                <Text color={k.hue}>{k.icon} </Text>
                {meter(k.pct, k.hue)}
                <Box width={isStacked ? undefined : valueWidth} marginLeft={isStacked ? 1 : 0} justifyContent="flex-end">
                  {k.value}
                </Box>
              </Box>
            ))}
          </Box>
        )}
        {cells.length === 0 && f.cost !== null && (
          <Text dimColor>session ${f.cost.toFixed(2)}</Text>
        )}
      </Box>
    )
  })
}
