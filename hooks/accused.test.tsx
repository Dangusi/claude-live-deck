import { expect, test } from 'claude-code/testing'

import { stopAt } from './guard.js'
import { price, wakeUsd } from './memory.js'
import { appended, begin, end, endWaiting, engine, rowOf, run, send, spawned, start, step, store, tool, type World } from './testkit.js'

// What a fresh accuser found in the guard (December 2026): each test was red before its repair.

const MIN = 60_000
const file = { file_path: '/shop/src/login.ts', old_string: 'a', new_string: 'b' }
const look = ($: any, id: string) => tool($, id, 'Read', { file_path: '/a' })
async function cold($: any, w: World, id: string, tokens: number, over: object = {}) {
  await begin($, w, id, over)
  await step($, w, id, tokens, '5m')
  await end($, w, id)
  await w.clock.advance(6 * MIN)
}

test('any reason wakes a cold agent: quotes, marks, small letters, other scripts; our own placeholder does not', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on, { guard: true })
  await start($)
  await cold($, w, 'a', 400_000)
  for (const no of ['Now the next page', 'WAKE ANYWAY:', 'WAKE ANYWAY: ', 'WAKE ANYWAY: <why>', 'WAKE ANYWAY: "why"', 'WAKE ANYWAY: and the reason.', '**WAKE ANYWAY:** ...'])
    expect([no, String((await send($, 'a', no)).deny).slice(0, 8)]).toEqual([no, 'NOT SENT'])
  for (const yes of ['WAKE ANYWAY: "which file first" is known only to that agent. Which one?', 'WAKE ANYWAY: <b>only it knows</b>', 'Wake anyway: only it knows', '**WAKE ANYWAY:** only it knows', 'WAKE ANYWAY: „tik ji žino"', 'WAKE ANYWAY:只有它知道', 'WAKE ANYWAY:\nonly it knows'])
    expect([yes, (await send($, 'a', yes)).deny]).toEqual([yes, undefined])
})
test('a message to an agent at work is never refused, also when an old cold one has the same name', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on, { guard: true })
  await start($)
  await cold($, w, 'old', 400_000, { name: 'worker' })
  expect((await send($, 'worker', 'Go on')).deny).toContain('NOT SENT')
  await begin($, w, 'new', { name: 'worker' }) // its first answer still streams
  expect((await send($, 'worker', 'One more detail')).deny).toBe(undefined)
  await begin($, w, 'late')
  await step($, w, 'late', 30_000, '5m')
  await end($, w, 'new')
  w.listed.set('late', { ...w.listed.get('late'), name: 'worker' }) // it got the name later
  expect((await send($, 'worker', 'One more detail')).deny).toBe(undefined)
})
test('"name [ref]" is somebody else than the agent called "name"', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on, { guard: true })
  await start($)
  await cold($, w, 'old', 400_000, { name: 'shop' })
  expect((await send($, 'shop [7f3a]', 'Hello other window')).deny).toBe(undefined)
})
test('a killed agent whose turn never completed counts as finished', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on, { guard: true })
  await start($)
  await begin($, w, 'a')
  await step($, w, 'a', 400_000, '5m')
  w.listed.set('a', { ...w.listed.get('a'), status: 'killed' })
  await w.clock.advance(60 * MIN)
  expect((await send($, 'a', 'Go on')).deny).toContain('NOT SENT')
})
test('one mention for a job, also when the agent answers questions meanwhile; another job gets its own', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on, { guard: true })
  await start($)
  await begin($, w, 'a')
  await step($, w, 'a', 50_000, '1h')
  await tool($, 'a', 'Bash', { command: 'server', run_in_background: true })
  await endWaiting($, w, 'a', ['server'])
  await w.clock.advance(11 * MIN)
  expect(appended).toHaveLength(1)
  for (let i = 0; i < 3; i++) {
    await begin($, w, 'a')
    await step($, w, 'a', 51_000, '1h')
    await endWaiting($, w, 'a', ['server'])
    await w.clock.advance(MIN)
  }
  expect(appended).toHaveLength(1)
  await begin($, w, 'a')
  await tool($, 'a', 'Bash', { command: 'watcher', run_in_background: true })
  await endWaiting($, w, 'a', ['watcher'])
  await w.clock.advance(11 * MIN)
  expect(appended).toHaveLength(2)
})
test('what the command and the picker promise is what happens, at every limit', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  for (const n of [100, 300, 420, 800]) {
    const said = (await run($, `guard ${n}k`)).text
    expect(said).toContain(`by ${n}k tokens, by ${Math.floor(n * 1.6)}k if it began changing files late`)
    const id = `a${n}`
    await begin($, w, id, { type: 'Explore', contextWindowSize: 2_000_000 })
    await step($, w, id, n * 1000 - 1, '1h')
    expect(await look($, id)).toBe('')
    await step($, w, id, n * 1000, '1h')
    expect(await look($, id)).toContain(`the limit for agents here is ${n}k`)
    for (const s of [undefined, 1, n * 500, n * 999, n * 1000, n * 5000]) {
      expect(stopAt(n * 1000, s) >= n * 1000).toBe(true)
      expect(stopAt(n * 1000, s) <= n * 1600).toBe(true)
    }
  }
})
test('the stop never lies beyond what the model holds', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on, { guard: true, guardLimit: 800_000 })
  await start($)
  await begin($, w, 'a', { contextWindowSize: 1_000_000 })
  await step($, w, 'a', 400_000, '1h')
  await tool($, 'a', 'Edit', file)
  await step($, w, 'a', 799_000, '1h')
  expect(await look($, 'a')).toBe('')
  await step($, w, 'a', 801_000, '1h')
  expect(await look($, 'a')).toContain('is 800k')
  await begin($, w, 'small', { contextWindowSize: 200_000 })
  await step($, w, 'small', 81_000, '5m')
  expect(await look($, 'small')).toContain('no file changed')
  await step($, w, 'small', 161_000, '5m')
  expect(await look($, 'small')).toContain('is 160k')
})
test('a limit below 100k is not taken, and the answer says why; nor one kept from before', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on, { guard: true, guardLimit: 30_000 })
  await start($)
  await begin($, w, 'a')
  await step($, w, 'a', 40_000, '5m')
  expect(await look($, 'a')).toBe('')
  for (const s of ['20k', '99k', '50000', '0']) expect((await run($, `guard ${s}`)).text).toContain('The lowest limit is 100k')
  expect(store.guardLimit).toBe(30_000)
  expect((await run($, 'guard 100k')).text).toContain('on at 100k')
})
test('a workflow agent has no word in its task, so it gets no notice either', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on, { guard: true })
  await start($)
  await $.agent.spawn({ prompt: 'Judge the page.', description: 'judge', subagentType: 'general-purpose', workflow: { runId: 'wf_1', agentIndex: 1 } } as any)
  expect(spawned[0].prompt).toBe('Judge the page.')
  await begin($, w, 'new', { description: 'judge' }) // the id the engine answered
  await step($, w, 'new', 700_000, '1h')
  expect(await look($, 'new')).toBe('')
})
test('waking costs what the price page says; no price for a model it does not name', { timeoutMs: 60_000 }, async ($, on) => {
  const usd = (model: string, ttl: '5m' | '1h', tokens = 400_000) => {
    const n = wakeUsd(tokens, model, ttl)
    return n === undefined ? 'none' : price(n, 'usd')
  }
  expect([usd('claude-opus-5-6', '5m'), usd('claude-opus-5-6', '1h'), usd('claude-opus-5', '5m'), usd('claude-opus-4-20250514', '1h')]).toEqual(['$2.00', '$3.20', '$2.50', '$12.00'])
  expect([usd('claude-fable-5-1', '5m'), usd('claude-fable-5-2', '1h'), usd('claude-mythos-5', '5m')]).toEqual(['$5.00', '$6.40', '$5.00'])
  expect([usd('claude-sonnet-5', '5m'), usd('claude-sonnet-4-6', '1h'), usd('claude-haiku-4-5-20251001', '5m')]).toEqual(['$1.00', '$2.40', '$0.50'])
  expect([usd('claude-haiku-5-5', '5m'), usd('claude-haiku-5-5', '1h'), usd('claude-haiku-5-5', '5m', 100_000), usd('claude-haiku-5-5', '5m', 100_001)]).toEqual(['$0.25', '$0.40', '$0.01', '$0.06'])
  expect([usd('claude-nova-9', '5m'), usd('us.anthropic.claude-haiku-5-5-v1:0', '5m'), usd('', '5m')]).toEqual(['none', 'none', 'none'])
  const w = engine(on, { guard: true })
  await start($)
  await begin($, w, 'a')
  w.listed.set('a', { ...w.listed.get('a'), status: 'waiting', tokenCount: 400_000, lastRequest: { at: 0, model: 'claude-nova-9', cacheTtl: '5m' } })
  const row = await rowOf($, w, 'a')
  expect(row).toContain('cold')
  expect(row).not.toContain('wake')
})
