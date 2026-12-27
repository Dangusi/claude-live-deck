import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Rested } from '../types'
import { shortTask, whoOf } from './names.js'
import { leftOf } from './memory.js'

// Agents that finished and could still be woken cheaply: "✓ resting: Dana 586k 47m · Login fix 189k 45m · +4", with
// their context and the minutes their prompt cache still lasts. When the cache runs out they leave the line at once:
// nobody has to do anything about them. Claude Code forgets a finished agent early (one in the foreground the moment
// it ends), so the mod keeps its own short record; the guard reads the same one before an agent is woken.

const resting = atom({ plugin: 'live-deck', key: 'resting' } as const, {})

const NAME_CHARS = 22
const KEEP = 60 // finished agents remembered, the newest
const LOOKUP_MS = 600_000 // look-ups leave after 10 minutes: nobody wakes a finished search
const LOOKUPS = new Set(['Explore', 'Plan', 'claude-code-guide', 'web-fetch', 'statusline-setup'])
const MIN_ROOM = 40 // narrower than this, the line is the first thing to go
const BUSY = new Set(['pending', 'running', 'waiting', 'idle'])

type Usage = {
  input_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number
  ephemeral_5m_input_tokens?: number; ephemeral_1h_input_tokens?: number; model?: string
}
export type Loop = Omit<Rested, 'done' | 'stopped' | 'job'>

// The agents at work, as their last request left them. Starts over on a reload, which costs one step of knowledge.
const loops = new Map<string, Loop>()

// Background jobs (a command, a monitor) each agent started, with when. Claude Code keeps an agent whose turn ended in
// the list as "waiting" for as long as one of them runs, so the row says that it is the job it waits for.
const jobs = new Map<string, Map<string, number>>()

/** After a tool of an agent: did it leave something running in the background? */
export async function noteJob($: EngineInterface, id: string, tool: string, result: unknown) {
  const r = (result && typeof result === 'object' ? result : {}) as Record<string, unknown>
  const job = r.backgroundTaskId ?? (tool === 'Monitor' ? r.taskId : undefined)
  if (typeof job !== 'string' || r.backgroundEndsWithFinalResponse || r.endsWithFinalResponse) return
  const ran = typeof r.timedOutAfterMs === 'number' ? r.timedOutAfterMs : 0 // moved to the background only then
  jobs.set(id, (jobs.get(id) ?? new Map<string, number>()).set(job, (await $.clock.now()) - ran))
}

/** At the end of its turn Claude Code says what still runs: the rest of its jobs are over. */
export function noteRunning(id: string, running: readonly { id: string }[] | undefined) {
  const own = jobs.get(id)
  if (!own || !running) return
  const alive = new Set(running.map((t) => t.id))
  for (const job of own.keys()) if (!alive.has(job)) own.delete(job)
}

async function listed($: EngineInterface, id: string): Promise<Loop | undefined> {
  const a = (await $.agent.list()).find((x) => x.id === id)
  if (!a) return undefined
  const r = a.lastRequest
  return { task: a.description.slice(0, 80), type: a.type, ...(a.name ? { name: a.name } : {}), tokens: a.tokenCount, ...(a.contextWindowSize ? { window: a.contextWindowSize } : {}), at: r?.at ?? 0, model: r?.model ?? a.model ?? '', ...(r?.cacheTtl ? { ttl: r.cacheTtl } : {}) }
}

/** After each response of an agent: how full it is and when its cache was last renewed. */
export async function noteStep($: EngineInterface, id: string, sentAt: number, u: Usage | null) {
  if (!u) return
  const tokens = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0)
  if (!tokens) return
  // only agents of the list: the engine's own side runs (a compaction, a memory note) are in none
  const was = loops.get(id) ?? (await listed($, id))
  if (!was) return
  const ttl = u.ephemeral_5m_input_tokens ? '5m' : u.ephemeral_1h_input_tokens ? '1h' : was.ttl
  loops.set(id, { ...was, tokens, at: sentAt, model: u.model ?? was.model, ...(ttl ? { ttl } : {}) })
}

/** A turn of an agent ended: it rests from now on (`stopped`: the person or an error ended it; not shown). */
export async function noteEnd($: EngineInterface, id: string, reason: string) {
  const now = await listed($, id).catch(() => undefined)
  const l = loops.get(id) ?? now // not seen at work: the mod was reloaded meanwhile
  loops.delete(id)
  if (!l || !l.tokens) return
  if (now?.name) l.name = now.name // one started in the background may get it late
  const [job] = [...(jobs.get(id) ?? [])].sort((a, b) => a[1] - b[1]) // the one that runs longest
  if (!job) jobs.delete(id)
  const r: Rested = { ...l, done: await $.clock.now(), ...(job ? { job: { id: job[0], since: job[1] } } : {}), ...(reason === 'answer' ? {} : { stopped: true }) }
  // kept with the conversation: after a resume the guard still knows whom not to wake
  await update($, resting, (all) => Object.fromEntries([[id, r] as const, ...Object.entries(all).filter(([k]) => k !== id)].slice(0, KEEP)), { lasts: 'transcript' })
}

/** It works again. */
export async function noteStart($: EngineInterface, id: string) {
  const r = (await read($, resting))[id]
  if (!r) return
  const { done: _done, stopped: _stopped, job: _job, ...l } = r
  loops.set(id, l)
  await update($, resting, (all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== id)), { lasts: 'transcript' })
}

export const loopOf = (id: string): Loop | undefined => loops.get(id)

/** Agents whose turn ended while a job of theirs has run for `ms` or longer. */
export async function longJobs($: EngineInterface, ms: number): Promise<{ id: string; task: string; job: string; ran: number; parentId?: string }[]> {
  const now = await $.clock.now()
  const due = Object.entries(await read($, resting)).filter(([, r]) => r.job && !r.stopped && now - r.job.since >= ms)
  if (due.length === 0) return []
  const waiting = new Map((await $.agent.list()).filter((a) => a.status === 'waiting').map((a) => [a.id, a]))
  return due.flatMap(([id, r]) => {
    const a = waiting.get(id)
    return a ? [{ id, task: r.task || r.type, job: r.job!.id, ran: now - r.job!.since, ...(a.parentId ? { parentId: a.parentId } : {}) }] : []
  })
}

/**
 * Whom a message goes to: by id or name, one at work before one that rests. A "name [ref]" is somebody in another
 * session, so it matches nobody here.
 */
export async function findAgent($: EngineInterface, to: string): Promise<{ id: string; agent: Loop; isBusy: boolean } | undefined> {
  const all = await $.agent.list().catch(() => [])
  const busy = all.find((a) => (a.id === to || a.name === to) && BUSY.has(a.status))
  if (busy) {
    const agent = loops.get(busy.id) ?? (await read($, resting))[busy.id] ?? (await listed($, busy.id)) // waiting; or its first answer still streams
    return agent && { id: busy.id, agent, isBusy: true }
  }
  const isIt = ([id, a]: [string, Loop]) => id === to || a.name === to
  const at = [...loops].find(isIt)
  if (at) return { id: at[0], agent: at[1], isBusy: !all.some((a) => a.id === at[0]) } // listed and not busy: stopped before its turn could end
  const r = Object.entries(await read($, resting)).find(isIt)
  return r && { id: r[0], agent: r[1], isBusy: false }
}

// An agent whose turn ended may still wait for its own background command: it wakes by itself and is not resting.
async function busyIds($: EngineInterface): Promise<Set<string>> {
  try {
    return new Set((await $.agent.list()).filter((a) => BUSY.has(a.status)).map((a) => a.id))
  } catch {
    return new Set()
  }
}

/** "Dana: check the login" -> "Dana"; without a name in front, a short form of the task. */
export function restName(r: { task: string; type: string }): string {
  const t = r.task.replace(/\s+/g, ' ').trim()
  const lead = t.includes(':') ? t.slice(0, t.indexOf(':')).trim() : ''
  return lead.length > 1 && lead.length <= NAME_CHARS ? lead : shortTask(t, NAME_CHARS) || whoOf(r.type, '') || r.type
}

/** The line for `room` cells, '' for none. */
export function restLine(all: Rested[], now: number, room: number): string {
  if (room < MIN_ROOM) return ''
  const names = new Map<string, string>()
  let count = 0
  for (const r of [...all].sort((a, b) => b.done - a.done)) {
    const left = r.ttl ? leftOf(r.at, r.ttl, now) : 0
    if (r.stopped || left <= 0 || (LOOKUPS.has(r.type) && now - r.done > LOOKUP_MS)) continue
    count++
    const name = restName(r)
    if (!names.has(name)) names.set(name, `${name} ${Math.floor(r.tokens / 1000)}k ${left < 60_000 ? '<1m' : `${Math.floor(left / 60_000)}m`}`)
  }
  let out = ''
  let shown = 0
  for (const piece of names.values()) {
    const longer = out ? `${out} · ${piece}` : `✓ resting: ${piece}`
    const rest = count - shown - 1
    if (longer.length + (rest ? ` · +${rest}`.length : 0) > room) break
    out = longer
    shown++
  }
  return out && count > shown ? `${out} · +${count - shown}` : out
}

export async function drawnRest($: EngineInterface, room: number): Promise<string> {
  const all = Object.entries(await read($, resting))
  if (all.length === 0) return ''
  const busy = await busyIds($)
  return restLine(all.filter(([id]) => !busy.has(id)).map(([, r]) => r), await $.clock.now(), room)
}
