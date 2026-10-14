import { expect, test } from 'claude-code/testing'

import { feedLine } from '../hooks/feed'
import { FIXTURES } from './fixtures/feed-fixtures'

test('every fixture event gives the line office-hook.py wrote', async () => {
  for (const { event, line } of FIXTURES) {
    const got = feedLine(event, 123.5)
    expect(got.ts).toBe(123.5)
    const { ts, ...rest } = got
    expect(rest).toEqual(line)
  }
})

test('the timestamp comes first, like the Python line', async () => {
  expect(Object.keys(feedLine({ hook_event_name: 'Stop', session_id: 's' }, 1))[0]).toBe('ts')
})
