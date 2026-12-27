import { expect, test } from 'claude-code/testing'

import { begin, end, engine, NOW, run, start, step, bar, type World } from './testkit.js'

// The resting line: agents that finished, their context and the minutes their cache still lasts; gone when it ran out.

const line = async ($: any, props: object = {}) => (await bar($, props)).find((t) => t.startsWith('✓ resting')) ?? ''
async function rested($: any, w: World, id: string, description: string, tokens: number, ttl: '5m' | '1h' = '1h', over: object = {}, leaves = false) {
  await begin($, w, id, { description, ...over })
  await step($, w, id, tokens, ttl)
  await end($, w, id, 'answer', leaves)
}
const MIN = 60_000

test('a finished agent rests: name before the colon, context, minutes left; the newest first', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  expect(await line($)).toBe('')
  await rested($, w, 'a', 'Rita: write the tests', 189_900)
  await w.clock.advance(2 * MIN)
  await rested($, w, 'b', 'Check the login flow of the shop', 586_000)
  expect(await line($)).toBe('✓ resting: Check the login flow… 586k 60m · Rita 189k 58m')
})
test('an agent Claude Code forgets the moment it ends still rests here', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  await rested($, w, 'a', 'Rita: tests', 50_000, '1h', {}, true)
  expect(await line($)).toBe('✓ resting: Rita 50k 60m')
})
test('5-minute copy: gone when it ran out, never red', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  await rested($, w, 'a', 'Rita: tests', 300_000, '5m')
  await w.clock.advance(4 * MIN)
  expect(await line($)).toBe('✓ resting: Rita 300k 1m')
  await w.clock.advance(30_000)
  expect(await line($)).toContain('<1m')
  await w.clock.advance(30_000)
  expect((await bar($)).join(' ')).not.toContain('Rita')
})
test('1-hour copy: there after 59 minutes, gone after 60', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  await rested($, w, 'a', 'Rita: tests', 300_000, '1h')
  await w.clock.advance(59 * MIN)
  expect(await line($)).toBe('✓ resting: Rita 300k 1m')
  await w.clock.advance(MIN)
  expect(await line($)).toBe('')
})
test('not in the line: at work, waiting for its own command, woken again, stopped by the person', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  await begin($, w, 'a', { description: 'Rita: tests' })
  await step($, w, 'a', 300_000, '1h')
  expect(await line($)).toBe('')
  await end($, w, 'a')
  w.listed.set('a', { ...w.listed.get('a'), status: 'waiting' })
  expect(await line($)).toBe('')
  w.listed.set('a', { ...w.listed.get('a'), status: 'completed' })
  expect(await line($)).toContain('Rita')
  await begin($, w, 'a', { description: 'Rita: tests' })
  expect(await line($)).toBe('')
  await step($, w, 'a', 310_000, '1h')
  await end($, w, 'a', 'aborted')
  expect(await line($)).toBe('')
})
test('no name twice: the newest keeps it, the other is counted', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  await rested($, w, 'a', 'Rita: first job', 100_000)
  await w.clock.advance(MIN)
  await rested($, w, 'b', 'Rita: second job', 200_000)
  expect(await line($)).toBe('✓ resting: Rita 200k 60m · +1')
})
test('one line whatever the width: what does not fit is counted, and in a narrow window it goes first', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  for (const [i, n] of ['Anna', 'Berta', 'Carla', 'Doris', 'Emma', 'Frida', 'Greta'].entries()) await rested($, w, `a${i}`, `${n}: job`, 100_000)
  for (const columns of [200, 120, 80, 60, 45]) {
    const s = await line($, { columns })
    expect(s.length <= columns - 2).toBe(true)
    const shown = (s.match(/100k/g) ?? []).length
    expect(shown + Number(/\+(\d+)$/.exec(s)?.[1] ?? 0)).toBe(7)
    expect(shown > 0).toBe(true)
  }
  expect(await line($, { columns: 40 })).toBe('')
  expect((await bar($, { columns: 40 })).join('')).toContain('Opus 5.6')
})
test('few rows: the bar and the own status line keep theirs, the resting line goes', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  await run($, 'bar both')
  await rested($, w, 'a', 'Rita: tests', 100_000)
  expect(await line($, { text: 'mine', maxRows: 3 })).toContain('Rita')
  const two = await bar($, { text: 'mine', maxRows: 2 })
  expect(two.join('')).not.toContain('Rita')
  expect(two[two.length - 1]).toBe('mine')
  expect(await line($, { text: 'one\ntwo', maxRows: 3 })).toBe('')
})
test('beside a status line of one\'s own: everything once, in every setting of the bar', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  await rested($, w, 'a', 'Rita: tests', 100_000)
  const times = (all: string[], s: string) => all.filter((t) => t.includes(s)).length
  for (const [how, model, mine] of [['both', 1, 1], ['mine', 0, 1], ['replace', 1, 0], ['off', 0, 1]] as const) {
    await run($, `bar ${how}`)
    const all = await bar($, { text: 'running tests 4m' })
    expect([how, times(all, 'Opus 5.6'), times(all, 'running tests 4m'), times(all, '✓ resting')]).toEqual([how, model, mine, 1])
  }
  await run($, 'bar both')
  const none = await bar($, { text: null })
  expect([times(none, 'Opus 5.6'), times(none, 'resting')]).toEqual([1, 1])
})
test('it belongs to the agent list: list off, no line; without the bar it is still there', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  await rested($, w, 'a', 'Rita: tests', 100_000)
  await run($, 'only list')
  expect((await bar($)).filter((t) => t !== 'NOTHING')).toEqual(['✓ resting: Rita 100k 60m'])
  await run($, 'only bar')
  expect(await line($)).toBe('')
  expect((await bar($)).join('')).toContain('Opus 5.6')
})
test('the mod was reloaded while the agent worked: Claude Code\'s own numbers do', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  await begin($, w, 'a', { description: 'Rita: tests', tokenCount: 77_000, lastRequest: { at: NOW, model: 'claude-opus-5-6', cacheTtl: '1h' } })
  await end($, w, 'a')
  expect(await line($)).toBe('✓ resting: Rita 77k 60m')
})
test('typing off: the line is counted all the same', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on, { typing: 'off' })
  await start($)
  await rested($, w, 'a', 'Rita: tests', 100_000)
  expect(await line($)).toContain('Rita 100k')
})
test('look-ups leave after ten minutes, side runs of the engine never come', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  await rested($, w, 'a', 'Find the config', 40_000, '1h', { type: 'Explore' })
  await $.turn.start({ text: '', turnId: 't-x', agentId: 'x' })
  await step($, w, 'x', 400_000, '1h')
  await end($, w, 'x', 'answer', true)
  expect(await line($)).toBe('✓ resting: Find the config 40k 60m')
  await w.clock.advance(11 * MIN)
  expect(await line($)).toBe('')
})
