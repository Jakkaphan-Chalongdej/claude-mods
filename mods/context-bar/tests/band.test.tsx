import { expect, test } from 'claude-code/testing'

const cats = [
  { name: 'System prompt', tokens: 4700, color: 'inactive', isDeferred: false, kind: 'used' },
  { name: 'Messages', tokens: 84000, color: 'permission', isDeferred: false, kind: 'used' },
  { name: 'Free space', tokens: 811000, color: 'promptBorder', isDeferred: false, kind: 'free' },
  { name: 'Autocompact buffer', tokens: 33000, color: 'inactive', isDeferred: false, kind: 'buffer' },
]

test('band draws on terminal and desktop', async ($, on) => {
  on('session.usage', () => ({ value: {
    startedAt: 0,
    context: {
      tokens: 156000,
      window: 1000000,
      percent: 16,
      breakdown: { categories: cats, totalTokens: 156000, maxTokens: 1000000, rawMaxTokens: 1000000, percentage: 16 },
    },
    rateLimits: [],
  } }))
  on('session.start', ($$, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'context-bar' } }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'context-bar',
      surface,
      component: 'AbovePrompt',
      props: { hasSurvey: false, isWorking: false, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 10 }, view: {} },
    })
    expect(await ui.find({ type: 'Text', text: /◆/ })).toBeDefined()
    await ui.unmount()
  }
})

const usage = {
  startedAt: 0,
  context: {
    tokens: 156000,
    window: 1000000,
    percent: 16,
    breakdown: { categories: cats, totalTokens: 156000, maxTokens: 1000000, rawMaxTokens: 1000000, percentage: 16 },
  },
  rateLimits: [
    { kind: 'five_hour', percentUsed: 34, resetsAt: new Date(Date.now() + 134 * 60000).toISOString() },
    { kind: 'seven_day', percentUsed: 91 },
  ],
  cost: { usd: 1.84 },
}

const mountAt = async ($: any, on: any, bodyColumns: number) => {
  on('session.usage', () => ({ value: usage }))
  on('session.start', ($$: any, e: any) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'context-bar' } }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  return $.ui.mount({
    plugin: 'context-bar',
    surface: 'terminal',
    component: 'AbovePrompt',
    props: { hasSurvey: false, isWorking: false, maxRows: 10, bodyColumns, scroll: { offset: 0, bodyRows: 10 }, view: {} },
  })
}

test('a wide band shows every meter with its reset and the cost', async ($, on) => {
  const ui = await mountAt($, on, 140)
  expect(await ui.find({ type: 'Text', text: /☀/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /☾/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /↻ 2h1\dm/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /91%/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /\$1\.84/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /mcp|msgs/ })).toBeDefined()
  await ui.unmount()
})

test('a medium band drops the resets but keeps the percentages', async ($, on) => {
  const ui = await mountAt($, on, 72)
  expect(await ui.find({ type: 'Text', text: /34%/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /↻/ })).toBeUndefined()
  await ui.unmount()
})

test('a narrow band stacks the meters and keeps their resets', async ($, on) => {
  const ui = await mountAt($, on, 50)
  expect(await ui.find({ type: 'Text', text: /↻ 2h1\dm/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /msgs/ })).toBeUndefined()
  await ui.unmount()
})
