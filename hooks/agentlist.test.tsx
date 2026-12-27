import { expect, mock, test } from 'claude-code/testing'

// The agent list under the prompt: name, task, model, context, cost and cache in one row; red when the cache ran out.

const NOW = 100_000_000
const ran = (minutesAgo: number, cacheTtl = '1h') => ({ at: NOW - minutesAgo * 60_000, model: 'claude-opus-5-6', effort: 'high', cacheTtl })
const row = (over: object) => ({
  id: 'a1', description: 'Check the login flow', type: 'shop-worker', status: 'running', kind: 'local_agent',
  taskStatus: 'running', label: 'Reading', startTime: NOW - 61_000, cwd: '/x', tokenCount: 327_200, tokenSamples: [],
  hasRow: true, rowIds: ['a1'], columns: 120, isHidden: false, model: 'claude-opus-5-6', effort: 'high',
  cost: { usd: 10 }, lastRequest: ran(1), ...over,
}) as any

const store: Record<string, unknown> = {}
function engine(on: any, saved: Record<string, unknown> = {}) {
  for (const k of Object.keys(store)) delete store[k]
  Object.assign(store, { welcomed: true }, saved)
  mock.clock(on, { now: NOW })
  on('store.get', (_: any, e: any) => ({ value: store[e.key] }))
  on('store.set', (_: any, e: any) => ((store[e.key] = e.value), { value: undefined }))
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)
    return <Text>ENGINE</Text>
  })
}
const start = ($: any) => $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
const run = ($: any, args: string, command = 'live-deck') =>
  $.command.run({ command, args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 100 } } as any)

async function drawn($: any, over: object = {}) {
  const ui = await $.ui.mount({ plugin: 'live-deck', surface: 'terminal', component: 'AgentRow', requestId: 'a1', props: row(over) })
  const all = await ui.findAll({ type: 'Text' })
  const out = { text: all.map((t: any) => t.text).join(''), reds: all.filter((t: any) => t.props?.color === '#c50f1f').map((t: any) => t.text) }
  await ui.unmount()
  return out
}

test('one row: project, task, model, effort, context and cost', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on)
  await start($)
  const { text, reds } = await drawn($)
  expect(text).toBe('Shop · Check the login flowOpus 5.6 high · ctx 327k · $10.00')
  expect(reds.length).toBe(0)
})
test('waiting: the minutes the cache still lasts', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on)
  await start($)
  expect((await drawn($, { status: 'waiting', lastRequest: ran(20) })).text).toContain('waiting · cache 40m')
})
test('cache ran out: the name is red and the price of the next step stands there', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on)
  await start($)
  const { text, reds } = await drawn($, { status: 'waiting', tokenCount: 400_000, lastRequest: ran(60) })
  expect(text).toContain('cold · wake $3.20')
  expect(reds.join('')).toContain('Check the login flow')
  expect((await drawn($, { tokenCount: 400_000, lastRequest: ran(6, '5m') })).text).toContain('cold · wake $2.00')
})
test('euros and off are remembered; off leaves the row to the engine', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on)
  await start($)
  await run($, 'list eur')
  expect((await drawn($)).text).toContain('€9.20')
  expect(store.money).toBe('eur')
  await run($, 'list off')
  expect((await drawn($)).text).toBe('ENGINE')
  expect(store.list).toBe(false)
  await run($, 'list on')
  expect((await drawn($)).text).toContain('Shop')
})
test('starts as it was left', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on, { list: false, money: 'eur' })
  await start($)
  expect((await drawn($)).text).toBe('ENGINE')
})
test('names: roles are not doubled, the catch-all type disappears, reviewers check', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on)
  await start($)
  expect((await drawn($, { type: 'shop-reviewer', description: 'Tester: gamer' })).text).toContain('Shop · Tester: gamer')
  expect((await drawn($, { type: 'shop-reviewer' })).text).toContain('Shop check · Check')
  expect((await drawn($, { type: 'claude', description: 'Critic: the plan' })).text.startsWith('Critic: the plan')).toBe(true)
})
test('no numbers yet: no crash', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on)
  await start($)
  expect((await drawn($, { tokenCount: 0, lastRequest: undefined, cost: undefined, model: undefined, effort: undefined })).text).toContain('ctx 0k')
})
test('a narrow window keeps the red part', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on)
  await start($)
  const { text } = await drawn($, { columns: 60, description: 'x'.repeat(200), status: 'waiting', lastRequest: ran(70) })
  expect(text.length <= 60).toBe(true)
  expect(text).toContain('cold')
})
test('the old command name still works', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on)
  await start($)
  await run($, 'list eur', 'live-typing')
  expect((await drawn($)).text).toContain('€9.20')
})
