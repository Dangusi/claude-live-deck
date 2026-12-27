import { expect, test } from 'claude-code/testing'

import { appended, bar, begin, end, endWaiting, engine, rowOf, start, step, tool } from './testkit.js'

// An agent whose turn ended while a background job of its own still runs: the row says so, and with the guard on
// whoever started the agent gets one hint after ten minutes.

const MIN = 60_000
const job = (name: string) => ({ command: name, run_in_background: true })

test('the row says that it waits for its job, and for how long the job has run', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  await begin($, w, 'a', { tokenCount: 50_000 })
  await step($, w, 'a', 50_000, '1h')
  await tool($, 'a', 'Bash', job('server'))
  await endWaiting($, w, 'a', ['server', 'of-somebody-else'])
  expect(await rowOf($, w, 'a')).toMatch(/waiting for its job$/)
  await w.clock.advance(21 * MIN)
  expect(await rowOf($, w, 'a')).toContain('waiting for its job 21m')
  expect((await bar($)).join('')).not.toContain('resting')
  expect(await rowOf($, w, 'a', 70)).toContain('waiting for its job 21m') // narrow: this stays longer than the price
})
test('several jobs: the one that runs longest; one that is over does not count', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  await begin($, w, 'a')
  await step($, w, 'a', 50_000, '1h')
  await tool($, 'a', 'Bash', job('first'))
  await w.clock.advance(5 * MIN)
  await tool($, 'a', 'Bash', job('second'))
  await w.clock.advance(5 * MIN)
  await tool($, 'a', 'Bash', job('third'))
  await endWaiting($, w, 'a', ['second', 'third'])
  expect(await rowOf($, w, 'a')).toContain('waiting for its job 5m')
  await begin($, w, 'a') // the second ended and woke it
  await endWaiting($, w, 'a', ['third'])
  await w.clock.advance(MIN)
  expect(await rowOf($, w, 'a')).toContain('waiting for its job 1m')
  await begin($, w, 'a')
  await $.classic.SubagentStop({ agent_id: 'a', agent_type: 'x', agent_transcript_path: '/x', stop_hook_active: false, background_tasks: [] } as any)
  await end($, w, 'a')
  expect((await bar($)).join('')).toContain('✓ resting: Dana')
})
test('waiting for something else (another agent, an unknown job): just waiting', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  await begin($, w, 'a')
  await step($, w, 'a', 50_000, '1h')
  await endWaiting($, w, 'a', ['of-somebody-else'])
  const s = await rowOf($, w, 'a')
  expect(s).toContain('waiting')
  expect(s).not.toContain('its job')
})
test('guard on: one hint after ten minutes, to who started the agent; never again', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on, { guard: true })
  await start($)
  await begin($, w, 'a')
  await step($, w, 'a', 50_000, '1h')
  await tool($, 'a', 'Bash', job('server'))
  await endWaiting($, w, 'a', ['server'])
  await w.clock.advance(9 * MIN)
  expect(appended).toHaveLength(0)
  await w.clock.advance(2 * MIN)
  expect(appended).toHaveLength(1)
  expect(appended[0].agentId).toBe(undefined)
  const s = appended[0].message.content[0].text
  expect(s).toContain('agent "Dana: job a" ended its turn')
  expect(s).toContain('task id server')
  await w.clock.advance(30 * MIN)
  expect(appended).toHaveLength(1)
})
test('no hint: guard off, the job over, or the agent still at work', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  await begin($, w, 'a')
  await step($, w, 'a', 50_000, '1h')
  await tool($, 'a', 'Bash', job('server'))
  await endWaiting($, w, 'a', ['server'])
  await w.clock.advance(20 * MIN)
  expect(appended).toHaveLength(0)
})
test('guard on, agent at work for long with its job: no hint', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on, { guard: true })
  await start($)
  await begin($, w, 'a')
  await step($, w, 'a', 50_000, '1h')
  await tool($, 'a', 'Bash', job('server'))
  await w.clock.advance(20 * MIN)
  await endWaiting($, w, 'a', [])
  await w.clock.advance(20 * MIN)
  expect(appended).toHaveLength(0)
})
