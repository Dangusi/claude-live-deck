import { expect, mock, test } from 'claude-code/testing'

// The status bar: only without a status line of one's own; context, cache, limits with a pace mark, cost.

const NOW = Date.UTC(2026, 0, 6, 12, 0, 0)
const HOUR = 3_600_000
const usage = (over: object = {}) => ({
  startedAt: NOW - HOUR, context: { tokens: 128_400, window: 200_000, percent: 64 },
  rateLimits: [
    { kind: 'five_hour', percentUsed: 47, resetsAt: new Date(NOW + 2.5 * HOUR).toISOString() },
    { kind: 'seven_day', percentUsed: 65, resetsAt: new Date(NOW + 84 * HOUR).toISOString() },
  ],
  cost: { usd: 23.54 }, promptCache: { isWarm: true, ttl: '1h', expiresAt: NOW + 58 * 60_000 }, ...over,
})
const store: Record<string, unknown> = {}
let file: string | null = null
let asked: any[] = []
let logged: string[] = []
function engine(on: any, u: object = usage(), saved: Record<string, unknown> = { welcomed: true }, answers: string[] = []) {
  for (const k of Object.keys(store)) delete store[k]
  Object.assign(store, saved)
  asked = []
  logged = []
  file = null
  const clock = mock.clock(on, { now: NOW })
  on('ui.log', (_: any, e: any) => (logged.push(e.text), { value: undefined }))
  on('tool.call', { tool: 'AskUserQuestion' }, (_: any, e: any) => {
    const q = e.questions[0]
    asked.push(q)
    const a = answers.shift()
    return a === undefined ? { deny: 'dismissed' } : { result: { questions: e.questions, answers: { [q.question]: a } } }
  })
  on('store.get', (_: any, e: any) => ({ value: store[e.key] }))
  on('store.set', (_: any, e: any) => ((store[e.key] = e.value), { value: undefined }))
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: u }))
  on('session.id', () => ({ value: 's-now' }))
  on('session.info', () => ({ value: { transcriptPath: 'C:\\Users\\me\\.claude\\projects\\C--shop\\s-now.jsonl' } }))
  on('store.keys', () => ({ value: Object.keys(store) }))
  on('fs.read', (_: any, e: any) => {
    if (file === null || !/[\\/]me[\\/]\.claude[\\/]live-deck-total\.json$/.test(e.path)) throw new Error('no such file')
    return { value: file }
  })
  on('session.measure', (_: any, e: any) => ({ changed: e.changed }))
  on('session.model', () => ({ value: 'claude-opus-5-6' }))
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)
    return <Text>{e.component === 'StatusLine' ? (e.props.text ?? 'NOTHING') : 'ENGINE'}</Text>
  })
  return clock
}
const start = ($: any) => $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
const run = ($: any, args: string) =>
  $.command.run({ command: 'live-deck', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 100 } } as any)
async function drawn($: any, props: object = {}) {
  const ui = await $.ui.mount({ plugin: 'live-deck', surface: 'terminal', component: 'StatusLine', requestId: 'statusLine', props: { text: null, isManaged: false, isWorking: false, maxRows: 3, columns: 160, ...props } })
  const all = await ui.findAll({ type: 'Text' })
  await ui.unmount()
  return all.map((t: any) => t.text).join('')
}

test('everything on one line, with the pace mark in the bars', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on)
  await start($)
  const s = await drawn($)
  expect(s).toContain('Opus 5.6 · ctx 128k 64% · cache 58m · 5h ████│▓▓▓▓ 47%')
  expect(s).toContain('week ████│█▓▓▓ 65% ↻ ')
  expect(s.endsWith(' · $23.54')).toBe(true)
})
test('a status line of one\'s own stays as it is', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on)
  await start($)
  expect(await drawn($, { text: 'mine' })).toBe('mine')
})
test('cold cache is said; no limits and no cost: they are left out', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on, usage({ rateLimits: [], cost: undefined, promptCache: { isWarm: false, ttl: '1h', expiresAt: NOW - 1000 } }))
  await start($)
  expect(await drawn($)).toBe('Opus 5.6 · ctx 128k 64% · cache cold')
})
test('narrow: the least important goes first', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on)
  await start($)
  const s = await drawn($, { columns: 60 })
  expect(s.length <= 58).toBe(true)
  expect(s).toContain('ctx 128k')
  expect(s).toContain('week')
  expect(s).not.toContain('$')
})
test('simple leaves only the typing, full brings everything back; both remembered', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on)
  await start($)
  await run($, 'simple')
  expect(await drawn($)).toBe('NOTHING')
  expect([store.typing, store.list, store.bar, store.snow]).toEqual(['on', false, 'off', false])
  await run($, 'full')
  expect(await drawn($)).toContain('Opus 5.6')
  expect([store.list, store.bar, store.snow]).toEqual([true, 'auto', true])
})
test('bar off', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on)
  await start($)
  await run($, 'bar off')
  expect(await drawn($)).toBe('NOTHING')
})
test('beside a status line of one\'s own: both, replace, and back to mine', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on)
  await start($)
  await run($, 'bar both')
  expect(await drawn($, { text: 'mine' })).toMatch(/^Opus 5\.6.*mine$/)
  await run($, 'bar replace')
  const s = await drawn($, { text: 'mine' })
  expect(s.startsWith('Opus 5.6')).toBe(true)
  expect(s).not.toContain('mine')
  await run($, 'bar mine')
  expect(await drawn($, { text: 'mine' })).toBe('mine')
})
test('first start: simple until answered, then full, then what to do with the own status line', { timeoutMs: 60_000 }, async ($, on) => {
  const clock = engine(on, usage(), {}, ['Full: typing, agent list, status bar, snow', 'Show both'])
  await start($)
  expect([store.list, store.bar, store.snow]).toEqual([false, 'off', false])
  expect(await drawn($, { text: 'mine' })).toBe('mine')
  await clock.advance(2000)
  expect(asked.map((q) => q.header)).toEqual(['live-deck', 'Status line'])
  expect([store.welcomed, store.list, store.bar, store.snow]).toEqual([true, true, 'both', true])
  expect(logged.join()).toContain('/live-deck bar mine')
})
test('first start, no status line of one\'s own: one question; simple stays simple', { timeoutMs: 60_000 }, async ($, on) => {
  const clock = engine(on, usage(), {}, ['Simple: only the live typing'])
  await start($)
  await clock.advance(2000)
  expect(asked.length).toBe(1)
  expect([store.welcomed, store.bar]).toEqual([true, 'off'])
  expect(await drawn($)).toBe('NOTHING')
})
test('closed without an answer: simple, and never asked again', { timeoutMs: 60_000 }, async ($, on) => {
  const clock = engine(on, usage(), {}, [])
  await start($)
  await clock.advance(2000)
  expect([asked.length, store.welcomed, store.bar]).toEqual([1, true, 'off'])
})
test('who used the mod before is not asked and keeps everything', { timeoutMs: 60_000 }, async ($, on) => {
  const clock = engine(on, usage(), { snow: true })
  await start($)
  await clock.advance(2000)
  expect(asked.length).toBe(0)
  expect(await drawn($)).toContain('Opus 5.6')
})
const measure = ($: any, usd: number) => $.session.measure({ ...usage({ cost: { usd } }), changed: ['cost'] } as any)

test('the total: every session on this computer, each counted once, plus what was spent before', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on, usage(), { welcomed: true, 'cost:s-old': 100, 'cost:s-older': 1100.5, 'cost:s-now': 3 })
  await start($)
  await measure($, 23.54)
  expect(store['cost:s-now']).toBe(23.54)
  expect(await drawn($)).toContain('$23.54 · Σ$1,224.04')
  await measure($, 20) // a resumed session that reports less never makes the entry smaller
  expect(store['cost:s-now']).toBe(23.54)
  await run($, 'spent 500')
  expect(await drawn($)).toContain('Σ$1,724.04')
})
test('a total written by another program is shown instead', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on, usage(), { welcomed: true, 'cost:s-old': 100 })
  file = '{"usd": 42000}'
  await start($)
  await measure($, 24)
  expect(await drawn($)).toContain('Σ$42,000.00')
})
test('weekly resets: done and still to come in this month of the plan', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on)
  await start($)
  await run($, 'plan 2025-12-20')
  expect(await drawn($)).toMatch(/↻ \w+ \d\d:\d\d ✓✓○○ ·/)
  await run($, 'plan off')
  expect(await drawn($)).not.toContain('○')
  expect((await run($, 'plan tomorrow')).text).toContain('YYYY-MM-DD')
})
test('first start, chosen parts: only those are on', { timeoutMs: 60_000 }, async ($, on) => {
  const clock = engine(on, usage(), {}, ['Let me choose the parts', 'Agent list, Snow'])
  await start($)
  await clock.advance(2000)
  expect(asked[1].multiSelect).toBe(true)
  expect([store.typing, store.list, store.bar, store.snow]).toEqual(['off', true, 'off', true])
  expect(logged.join()).toContain('On: agent list, snow.')
})
test('one part alone', { timeoutMs: 60_000 }, async ($, on) => {
  engine(on)
  await start($)
  await run($, 'only bar')
  expect([store.typing, store.list, store.bar, store.snow]).toEqual(['off', false, 'auto', false])
  expect(await drawn($)).toContain('Opus 5.6')
  await run($, 'only typing snow')
  expect([store.typing, store.list, store.bar, store.snow]).toEqual(['on', false, 'off', true])
  expect((await run($, 'only bananas')).text).toContain('/live-deck only bar')
  expect(store.snow).toBe(true)
})
