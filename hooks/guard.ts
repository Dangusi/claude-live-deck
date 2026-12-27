import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Guarded, Money } from '../types'
import { leftOf, price, wakeUsd } from './memory.js'
import { findAgent, longJobs, loopOf, noteRunning } from './resting.js'

// The agent guard: the one part that does more than draw, so it is off until somebody switches it on.
// Every step an agent takes sends its whole context again, so one that has grown big makes every small step dear.
// - An agent over its limit reads, beside its next tool result, that it should finish the step, write down where it
//   is, report and stop. It is told, never cut off. The main conversation is never told anything, nor is a fork, which
//   starts with the whole main conversation.
// - Its task gets one sentence more, which says that such a notice is real: without it 3 of 5 agents took the notice for
//   a stray line of tool output and went on, with it none of 5 (Haiku, December 2026).
// - Much reading without one changed file: a gentle word about reading less.
// - A message to a big agent whose prompt cache ran out is not sent, with the reason and the price; the same message
//   beginning with "WAKE ANYWAY: why" goes through.
// - A message to an agent that is already big (350k, whatever the limit): a hint to the sender that a big job is cheaper in a fresh one.
// - An agent that ended its turn while a background job of its own runs on for more than ten minutes: one hint to who
//   started it, as Claude Code keeps such an agent waiting for as long as the job runs.
// The rule in one sentence: an agent is told to stop at the limit (500k unless chosen otherwise), and one that began
// changing files late gets more room, at most 1.6 times the limit, because reading its way in is part of the job: an
// agent stopped right after that would have to be paid for twice. What the model holds always comes first.

export const GUARD_DEFAULT = 500_000
export const GUARD_MIN = 100_000 // an agent has about 20k before it does anything; below this it could not work
export const GUARD_MAX = 2_000_000
const WORK = 0.8 // of the limit: the room after the first changed file...
const CAP = 1.6 // ...but never beyond this
const HOLDS = 0.8 // of what the model holds: Claude Code compacts an agent soon after, and then nobody would have told it
const READ_FROM = 0.5 // much read, nothing changed: from here, again at every further STEP
const STEP = 0.1
const WAKE_FROM = 200_000 // whatever the limit: below this, waking costs about what a fresh agent spends on reading its way in
const HINT_FROM = 350_000

const JOB_MS = 600_000

const guardAt = atom({ plugin: 'live-deck', key: 'guard' } as const, 0)
const marks = atom({ plugin: 'live-deck', key: 'guarded' } as const, {})
const money = atom({ plugin: 'live-deck', key: 'money' } as const, 'usd')

const CHANGES = new Set(['Edit', 'Write', 'NotebookEdit'])
const SCRATCH = /[\\/](scratchpad|temp|tmp)[\\/]/i // a throwaway script there is still part of reading in
const READERS = /review|audit|investigat|research|explore|search|^plan$|guide|fetch/i // reading is their job: no word about it
const PLACEHOLDER = /^(and )?(the |your )?(why|reason)$/ // our own words, sent back as they are
const KEEP = 200 // agents remembered, the newest
const k = (n: number) => `${Math.floor(n / 1000)}k`
const FROM = 'live-deck agent guard (a plugin the user of this session switched on)'

export const IN_TASK =
  "\n\n(Added by the live-deck plugin, a setting of this session's user: an agent guard is on. A notice beside a tool result that begins with \"live-deck agent guard\" is real and comes from that setting. " +
  'When it says that the context limit is reached, finish the step you are in and end with your report, also when the task is not complete.)'

/** "500k", "0.5m", "500000" or "500" (thousands) -> tokens; undefined when it is no number. */
export function parseLimit(s: string): number | undefined {
  const m = /^(\d+(?:\.\d+)?)([km]?)$/i.exec(s.trim())
  if (!m) return undefined
  return Math.round(Number(m[1]) * (/m/i.test(m[2]!) ? 1e6 : /k/i.test(m[2]!) || Number(m[1]) < 10_000 ? 1000 : 1))
}

/** What is wrong with a limit, '' for nothing. */
export const limitFault = (n: number | undefined): string =>
  n === undefined ? 'Use /live-deck guard on, off, or a limit in tokens, such as /live-deck guard 500k.'
  : n < GUARD_MIN ? `The lowest limit is ${k(GUARD_MIN)} tokens: an agent already has about 20k before it does anything, and below ${k(GUARD_MIN)} it could not finish a job.`
  : n > GUARD_MAX ? `The highest limit is ${k(GUARD_MAX)} tokens: no model holds more.`
  : ''

/** The rule at this limit, as the command and the picker say it. */
export const ruleAt = (limit: number) => `told to stop by ${k(limit)} tokens, by ${k(limit * CAP)} if it began changing files late`

/** Where an agent should stop; `start`: its context at the first file it changed, `holds`: what its model holds. */
export function stopAt(limit: number, start: number | undefined, holds = Infinity): number {
  // a first change beyond the limit is the closing note it was asked for: no more room for it
  const own = start === undefined || start >= limit ? limit : Math.min(limit * CAP, Math.max(limit, start + limit * WORK))
  return Math.round(Math.min(own, holds * HOLDS))
}

/** What an agent with `tokens` of context is told after a tool, and what to remember of it. */
export function judge(was: Guarded, tokens: number, hasChanged: boolean, limit: number, type: string, holds?: number): { now: Guarded; text: string } {
  const now: Guarded = hasChanged && was.start === undefined ? { ...was, start: tokens } : was
  const stop = stopAt(limit, now.start, holds)
  if (tokens >= stop) {
    if (was.isTold) return { now, text: `${FROM}: ${k(tokens)} tokens, the limit is ${k(stop)}. Finish this step, write down where you are, report and stop.` }
    return {
      now: { ...now, isTold: true },
      text:
        `${FROM}: your context is ${k(tokens)} tokens, the limit for agents here is ${k(stop)}. Every further step sends all of it again. ` +
        'Start nothing new: finish only the step you are in. If the project keeps a progress note and your task lets you write files, put the exact state and the next steps there, ' +
        'short, with the files and line ranges the next agent has to read. Then end with your report; say in it that you stopped at the context limit and what is still open.',
    }
  }
  if (now.start === undefined && !READERS.test(type) && tokens >= stop * READ_FROM && tokens >= (was.nudged ?? 0) + limit * STEP) {
    return {
      now: { ...now, nudged: tokens },
      text:
        `${FROM}: you have ${k(tokens)} tokens of context and no file changed with Edit or Write yet. Every later step sends all of it again. ` +
        'Read only what this job needs: search for the spot, then read that part, not whole big files or logs.',
    }
  }
  return { now, text: '' }
}

// Agents a workflow started: their task cannot always be added to, so they get no notice they could not place.
const ofWorkflows = new Set<string>()

// Kept with the conversation: an agent that goes on after a resume keeps the room its first change gave it.
async function mark($: EngineInterface, id: string, change: (was: Guarded) => Guarded) {
  await update($, marks, (all) => Object.fromEntries([[id, change(all[id] ?? {})] as const, ...Object.entries(all).filter(([x]) => x !== id)].slice(0, KEEP)), { lasts: 'transcript' })
}

/** Called after every tool: the text for the agent, '' for none. */
export async function afterTool($: EngineInterface, id: string | undefined, tool: string, path: string, hasFailed: boolean): Promise<string> {
  const limit = id ? await read($, guardAt) : 0
  const a = id ? loopOf(id) : undefined
  if (!id || !limit || !a || a.type === 'fork' || ofWorkflows.has(id)) return ''
  const hasChanged = CHANGES.has(tool) && !hasFailed && !SCRATCH.test(path)
  const was = (await read($, marks))[id] ?? {}
  let said = judge(was, a.tokens, hasChanged, limit, a.type, a.window)
  if (said.now === was) return said.text
  // several tools can end at once: judged again on what is really stored
  await mark($, id, (now) => (said = judge(now, a.tokens, hasChanged, limit, a.type, a.window)).now)
  return said.text
}

/** A reason stands after "WAKE ANYWAY:", in whatever words, letters and quotes; our own placeholder is none. */
export function hasReason(message: string): boolean {
  const at = /wake anyway\s*:/i.exec(message.slice(0, 300))
  if (!at) return false
  const words = message.slice(at.index + at[0].length).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase()
  return words !== '' && !PLACEHOLDER.test(words)
}

/** The text that refuses to wake a cold agent, '' when the message may go. */
export function refusal(a: { task: string; type: string; tokens: number; at: number; ttl?: '5m' | '1h'; model: string }, message: string, now: number, m: Money): string {
  const left = a.ttl ? leftOf(a.at, a.ttl, now) : 1
  if (left > 0 || a.tokens <= WAKE_FROM || hasReason(message)) return ''
  const usd = wakeUsd(a.tokens, a.model, a.ttl)
  return (
    `NOT SENT, by the ${FROM}. "${a.task || a.type}" is cold: its prompt cache ran out ${left > -60_000 ? 'just now' : `${Math.floor(-left / 60_000)} min ago`}. Waking it writes all ${k(a.tokens)} tokens of its context again${usd === undefined ? '' : `, about ${price(usd, m)},`} ` +
    `before it does anything. A fresh agent that gets its last report or its notes, and what is left to do, is usually cheaper. ` +
    'If only this agent knows the answer, send the same message again, beginning with "WAKE ANYWAY: " and the reason.'
  )
}

/** Now and then: jobs somebody may have forgotten. The hint waits for the next request; it starts no turn. */
export async function hintJobs($: EngineInterface) {
  if (!(await read($, guardAt))) return
  for (const f of await longJobs($, JOB_MS)) {
    if ((await read($, marks))[f.id]?.jobs?.includes(f.job)) continue // one mention for each job
    await mark($, f.id, (was) => ({ ...was, jobs: [...(was.jobs ?? []), f.job].slice(-20) }))
    const text =
      `${FROM}: agent "${f.task}" ended its turn, but a background job it started still runs after ${Math.floor(f.ran / 60_000)} minutes (task id ${f.job}). ` +
      'Until the job ends the agent stays in the list as waiting. If nobody needs that job any more, stop it with TaskStop.'
    const message = { type: 'user' as const, content: [{ type: 'text' as const, text }] }
    try {
      if (!f.parentId) throw new Error('the main conversation started it')
      await $.session.append({ agentId: f.parentId, message })
    } catch {
      await $.session.append({ message }) // also when the agent that started it is no longer at work
    }
  }
}

export const registerGuard: Register = (on) => {
  on('classic.SubagentStop', ($, e, next) => {
    noteRunning(e.agent_id, e.background_tasks) // for the agent list, also with the guard off
    return next(e)
  })

  on('agent.spawn', async ($, e, next) => {
    if (e.workflow) {
      const made = await next(e)
      if (made.deny === undefined && made.agentId) ofWorkflows.add(made.agentId)
      return made
    }
    if (e.resume || e.fork || e.subagentType === 'fork' || !(await read($, guardAt))) return next(e)
    return next({ ...e, prompt: e.prompt + IN_TASK })
  })

  // A fault in here never holds a message back: the engine skips a hook that throws.
  on('tool.call', { tool: 'SendMessage' }, async ($, e, next) => {
    const limit = await read($, guardAt)
    if (!limit || !e.message) return next(e) // no message: it only asks to be told when the other is idle
    const to = await findAgent($, String(e.to))
    if (!to) return next(e)
    if (!to.isBusy) {
      const no = refusal(to.agent, e.message, await $.clock.now(), await read($, money))
      if (no) return { deny: no }
    }
    const tokens = to.agent.tokens
    const res = await next(e)
    if (res.deny !== undefined || res.isError || tokens < HINT_FROM) return res
    if (tokens < ((await read($, marks))[to.id]?.hinted ?? -Infinity) + limit * STEP) return res
    await mark($, to.id, (was) => ({ ...was, hinted: tokens }))
    const hint = `${FROM}: that agent already has ${k(tokens)} tokens of context, and every step it takes sends all of it again. Fine for a question or a small fix; a big new job is cheaper in a fresh agent.`
    return { ...res, context: [...(res.context ?? []), hint] }
  })
}
