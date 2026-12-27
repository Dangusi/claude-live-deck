import { mock } from 'claude-code/testing'

// Shared by guard.test.tsx and resting.test.tsx: an engine whose agents take steps, use tools and end.

export const NOW = 100_000_000_000
export const store: Record<string, unknown> = {}
export const sent: any[] = []
export const spawned: any[] = []
export const appended: any[] = [] // rows put into a conversation
export let asked: any[] = []
export let logged: string[] = []
export const files: { jobs?: unknown } = {} // jobs: what stands in live-deck-jobs.json; absent: no such file
export const reads = { jobs: 0 }
export const written: { path: string; at: number }[] = [] // files the mod wrote
type Step = { tokens: number; ttl?: '5m' | '1h' }

export function engine(on: any, saved: Record<string, unknown> = {}, answers: string[] = []) {
  for (const k of Object.keys(store)) delete store[k]
  Object.assign(store, { welcomed: true }, saved)
  sent.length = 0
  spawned.length = 0
  appended.length = 0
  delete files.jobs
  reads.jobs = 0
  written.length = 0
  asked = []
  logged = []
  const listed = new Map<string, any>()
  const next: Step[] = []
  const clock = mock.clock(on, { now: NOW })
  on('store.get', (_: any, e: any) => ({ value: store[e.key] }))
  on('store.set', (_: any, e: any) => ((store[e.key] = e.value), { value: undefined }))
  on('store.keys', () => ({ value: Object.keys(store) }))
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.log', (_: any, e: any) => (logged.push(e.text), { value: undefined }))
  on('session.id', () => ({ value: 's-now' }))
  on('session.info', () => ({ value: { transcriptPath: 'C:\\Users\\me\\.claude\\projects\\C--shop\\s-now.jsonl' } }))
  on('fs.write', (_: any, e: any) => (written.push({ path: String(e.path).replace(/\\/g, '/'), at: clock.now() }), { value: undefined }))
  on('fs.read', (_: any, e: any) => {
    const isJobs = String(e.path).endsWith('live-deck-jobs.json')
    if (isJobs) reads.jobs++
    if (!isJobs || files.jobs === undefined) return { deny: 'no such file' }
    return { value: typeof files.jobs === 'string' ? files.jobs : JSON.stringify(files.jobs) }
  })
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: NOW, context: { tokens: 10_000, window: 200_000, percent: 5 }, rateLimits: [] } }))
  on('session.model', () => ({ value: 'claude-opus-5-6' }))
  on('turn.start', (_: any, e: any) => ({ turnId: e.turnId }))
  on('turn.complete', (_: any, e: any) => ({ text: e.answer }))
  on('classic.SubagentStop', () => ({}))
  on('session.append', (_: any, e: any, next: any) => (appended.push(e), next(e)))
  on('agent.spawn', (_: any, e: any) => (spawned.push(e), { model: 'claude-opus-5-6', agentId: 'new' }))
  on('agent.list', () => ({ value: [...listed.values()] }))
  on('tool.call', (_: any, e: any) => {
    if (e.tool === 'AskUserQuestion') {
      asked.push(e.questions[0])
      const a = answers.shift()
      return a === undefined ? { deny: 'dismissed' } : { result: { questions: e.questions, answers: { [e.questions[0].question]: a } } }
    }
    if (e.tool === 'SendMessage') sent.push(e)
    if (e.run_in_background) return { result: { stdout: '', stderr: '', backgroundTaskId: e.command }, text: 'started' }
    return e.command === 'fails' || e.old_string === 'fails' ? { isError: true, result: 'no', text: 'no' } : { result: { stdout: '', stderr: '' }, text: 'ok' }
  })
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)
    return <Text>{e.component === 'StatusLine' ? (e.props.text ?? 'NOTHING') : 'ENGINE'}</Text>
  })
  on('turn.step', async function* (_: any, e: any) {
    const s = next.shift() ?? { tokens: 0 }
    const wrote = s.ttl === '1h' ? { ephemeral_1h_input_tokens: 500, ephemeral_5m_input_tokens: 0 } : s.ttl === '5m' ? { ephemeral_1h_input_tokens: 0, ephemeral_5m_input_tokens: 500 } : {}
    const usage = { input_tokens: 100, output_tokens: 50, cache_creation_input_tokens: 900, cache_read_input_tokens: s.tokens - 1000, model: 'claude-opus-5-6', ...wrote }
    yield { kind: 'stop', stopReason: 'tool_use', usage: s.tokens ? usage : null }
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'tool_use', usage: null }
  })
  return { clock, listed, next }
}
export type World = ReturnType<typeof engine>

export const start = ($: any) => $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
export const run = ($: any, args: string) =>
  $.command.run({ command: 'live-deck', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 100 } } as any)

export async function begin($: any, w: World, id: string, over: object = {}) {
  w.listed.set(id, { id, description: `Dana: job ${id}`, type: 'general-purpose', status: 'running', taskStatus: 'running', tokenCount: 0, hasRow: true, ...over })
  await $.turn.start({ text: 'go', turnId: `t-${id}`, agentId: id })
}
/** One response of an agent (or of the main conversation) with this much context. */
export async function step($: any, w: World, id: string | undefined, tokens: number, ttl?: '5m' | '1h') {
  w.next.push({ tokens, ttl })
  for await (const _ of $.turn.step({ turnId: `t-${id}`, index: 0, model: 'claude-opus-5-6', ...(id ? { agentId: id } : {}) })) void _
}
let calls = 0
/** A tool the agent uses; answers what it reads beside the result. */
export async function tool($: any, id: string | undefined, name: string, input: object = {}): Promise<string> {
  const r = await $.tool.call({ tool: name, tool_use_id: `u${++calls}`, ...input, ...(id ? { agentId: id } : {}) })
  return (r.context ?? []).join('\n')
}
/** The turn ends; `leaves`: Claude Code forgets the agent at once, as it does one in the foreground. */
export async function end($: any, w: World, id: string, reason = 'answer', leaves = false) {
  if (leaves) w.listed.delete(id)
  else w.listed.set(id, { ...w.listed.get(id), status: 'completed', taskStatus: 'completed' })
  await $.turn.complete({ turnId: `t-${id}`, answer: 'done', reason, agentId: id })
}
/** The turn ends while these background jobs (of anybody) still run: the agent stays in the list, waiting. */
export async function endWaiting($: any, w: World, id: string, running: string[]) {
  await $.classic.SubagentStop({ agent_id: id, agent_type: 'general-purpose', agent_transcript_path: '/x', stop_hook_active: false, background_tasks: running.map((x) => ({ id: x, type: 'shell', status: 'running', description: '' })) })
  w.listed.set(id, { ...w.listed.get(id), status: 'waiting', taskStatus: 'completed' })
  await $.turn.complete({ turnId: `t-${id}`, answer: 'done', reason: 'answer', agentId: id })
}
/** Its row in the agent list. */
export const rowOf = async ($: any, w: World, id: string, columns = 140): Promise<string> => (await rowInks($, w, id, columns)).map((t) => t.text).join('')
/** The same in pieces, with their colours. */
export async function rowInks($: any, w: World, id: string, columns = 140): Promise<{ text: string; color?: string; back?: string }[]> {
  const props = { tokenSamples: [], label: '', startTime: NOW, cwd: '/x', rowIds: [id], columns, isHidden: false, kind: 'local_agent', ...w.listed.get(id) }
  const ui = await $.ui.mount({ plugin: 'live-deck', surface: 'terminal', component: 'AgentRow', requestId: id, props })
  const all = await ui.findAll({ type: 'Text' })
  await ui.unmount()
  return all.map((t: any) => ({ text: t.text, color: t.props?.color, back: t.props?.backgroundColor }))
}
export const send = ($: any, to: string, message: string, over: object = {}) => $.tool.call({ tool: 'SendMessage', tool_use_id: `u${++calls}`, to, message, ...over })
export const bar = async ($: any, props: object = {}): Promise<string[]> => (await inks($, props)).map((t) => t.text)
/** The same with the colour of each piece. */
export async function inks($: any, props: object = {}): Promise<{ text: string; color?: string; back?: string }[]> {
  const ui = await $.ui.mount({ plugin: 'live-deck', surface: 'terminal', component: 'StatusLine', requestId: 'statusLine', props: { text: null, isManaged: false, isWorking: false, maxRows: 5, columns: 120, ...props } })
  const all = await ui.findAll({ type: 'Text' })
  await ui.unmount()
  return all.map((t: any) => ({ text: t.text, color: t.props?.color, back: t.props?.backgroundColor }))
}
