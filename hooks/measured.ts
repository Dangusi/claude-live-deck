import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { JobLinks, SentCommand } from '../types'
import type { Piece } from './memory.js'
import { oneLine } from './names.js'
import { claudeFolder } from './total.js'

// How much of the computer the running commands use. The mod measures nothing and starts nothing: a tool that does
// (a job queue, a monitor of your own) may write live-deck-jobs.json into the Claude folder (~/.claude):
//   { "t": 1798405891,                                  when it was written, in seconds; over 75 s old counts as no file
//     "threads": 12,                                    of the processor: a full bar in a row is all of them; without it no bar
//     "pc": { "cpu": 0.48, "gpu": 0.42 },               the whole computer, 0 to 1, in any words
//     "jobs": [{ "session": "<session id>", "name": "render", "cores": 1.3,
//                "since": 1798405489,                   when it was started or put in line, in seconds
//                "command": "--name render",            words that stand in the command that started it, in this order
//                "waiting": "for a free core" }] }      only for a job that has not begun
// A job stands in the row of the agent that started it, everything else on one line under the bar. The mod sees every
// command of every agent, so it is sure when `command` stands in those of one agent only, sent before the job began and
// not over by then. Where no command matches, a name does: "nora-render" is Nora's, if exactly one agent at work is called
// so ("Nora: draws the film"). When it is not sure, no row claims the job.
// While it can read the file the mod leaves a sign once a minute, live-deck-jobs/<session id> beside it: a writer that
// shows the jobs itself can stop for the windows with a fresh sign. Old signs may be deleted.

const FILE = 'live-deck-jobs.json'
const OLD_S = 75 // a status line that writes it may run only every 30 seconds
export const READ_MS = 5_000 // Claude Code asks for the agents' rows as often
const LOOK_EVERY = 6 // no file: looked for only every sixth time
const SIGNS = 'live-deck-jobs'
const SIGN_MS = 60_000
const COMMANDS = 300 // remembered, the newest
const KEPT = 50 // of them over a reload, each cut to TEXT characters
const TEXT = 1000
const NAME_CHARS = 24
const CELLS = 6 // of a bar, each filled in eight steps
const STEPS = ' ▏▎▍▌▋▊▉'
const BUSY = new Set(['pending', 'running', 'waiting', 'idle'])

type Job = { key: string; name: string; since: number; cores?: number; command?: string; waiting?: string }
export type Ink = Pick<Piece, 'text' | 'color'> & { isBar?: boolean }

const listOn = atom({ plugin: 'live-deck', key: 'list' } as const, true)

const links = atom({ plugin: 'live-deck', key: 'jobLinks' } as const, { commands: [], owners: {} })

let commands: SentCommand[] = []
let jobs: Job[] = [] // of this session
let pc: { name: string; share: number }[] = []
let owners = new Map<string, string>() // job -> the agent that started it, '' for none; decided once
let threads: number | undefined
let signed = { id: '', at: -Infinity } // the last sign left
let last = '' // what was read last, to draw only when it changed
let isThere = false
let looks = 0
let restored: Promise<void> | undefined // after a reload the variables above start over

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined)
// quotes, line breaks and `=` differ between a command as written and as it arrived
const plain = (s: string) => s.replace(/[\s"'`=\\]+/g, ' ').trim()

/** `part` stands in `text` as whole words. */
function has(text: string, part: string): boolean {
  for (let i = text.indexOf(part); part && i >= 0; i = text.indexOf(part, i + 1)) {
    if (!/[\w.-]/.test(text[i + part.length] ?? ' ') && !/[\w-]/.test(text[i - 1] ?? ' ')) return true
  }
  return false
}

const slug = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')

/** What each agent at work is called: the name it was given, and what stands before the colon of its task. */
async function atWork($: EngineInterface): Promise<{ id: string; names: string[] }[]> {
  return (await $.agent.list()).filter((a) => BUSY.has(a.status)).map((a) => {
    const lead = /^([^:]{2,24}):/.exec(oneLine(a.description))?.[1]
    return { id: a.id, names: [lead, a.name].map((n) => slug(n ?? '')).filter((n) => n.length > 1) }
  })
}

function ownerOf(j: Job, agents: { id: string; names: string[] }[]): string {
  const began = j.since * 1000
  // one second of room: `since` may be rounded
  const by = new Set(commands.filter((c) => j.command && c.at <= began + 1000 && (c.ended ?? Infinity) >= began - 1000 && has(c.text, j.command)).map((c) => c.owner))
  if (by.size) return by.size === 1 ? [...by][0]! : ''
  const called = agents.filter((a) => a.names.some((n) => slug(j.name).startsWith(`${n}-`)))
  return called.length === 1 ? called[0]!.id : ''
}

function parse(text: string, session: string, now: number): boolean {
  const d = JSON.parse(text) as { t?: unknown; threads?: unknown; pc?: unknown; jobs?: unknown } | null
  const t = num(d?.t)
  if (!d || t === undefined || Math.abs(now / 1000 - t) > OLD_S) return false
  jobs = (Array.isArray(d.jobs) ? d.jobs : []).flatMap((x: Record<string, unknown> | null): Job[] => {
    if (!x || x.session !== session || typeof x.name !== 'string' || !x.name.trim()) return []
    const name = [...oneLine(x.name)].slice(0, NAME_CHARS).join('')
    const since = num(x.since) ?? 0
    return [{
      key: `${since} ${x.name}`, name, since, cores: num(x.cores),
      command: typeof x.command === 'string' && num(x.since) !== undefined ? plain(x.command) : undefined,
      waiting: typeof x.waiting === 'string' ? oneLine(x.waiting).slice(0, 40) : undefined,
    }]
  }).sort((a, b) => a.since - b.since || (a.name < b.name ? -1 : 1))
  threads = num(d.threads) || undefined
  pc = Object.entries(d.pc && typeof d.pc === 'object' ? d.pc : {}).flatMap(([k, v]) =>
    typeof v === 'number' && Number.isFinite(v) ? [{ name: oneLine(k).slice(0, 16), share: Math.min(1, Math.max(0, v)) }] : [])
  return true
}

async function restore($: EngineInterface) {
  const was = (await read($, links).catch(() => undefined)) as Partial<JobLinks> | null | undefined
  const sent = (Array.isArray(was?.commands) ? was.commands : []).filter((c) => typeof c?.owner === 'string' && typeof c.text === 'string' && typeof c.at === 'number')
  commands = [...sent, ...commands]
  const own = was?.owners && typeof was.owners === 'object' ? Object.entries(was.owners).filter(([, id]) => typeof id === 'string') : []
  owners = new Map([...own, ...owners])
}

// The middle of a long command goes: what starts a job stands at its beginning or its end.
const short = (s: string) => (s.length <= TEXT ? s : `${s.slice(0, TEXT / 2)} … ${s.slice(-TEXT / 2)}`)
async function keep($: EngineInterface) {
  if (!isThere) return
  const now: JobLinks = { commands: commands.slice(-KEPT).map((c) => ({ ...c, text: short(c.text) })), owners: Object.fromEntries(owners) }
  await update($, links, () => now).catch(() => {})
}

/** Reads the file again; draws only when something shown has changed. */
export async function readJobs($: EngineInterface) {
  if (!isThere && looks++ % LOOK_EVERY) return
  await (restored ??= restore($))
  let found = false
  try {
    const root = await claudeFolder($)
    const id = await $.session.id()
    const at = await $.clock.now()
    if (root) found = parse(await $.fs.read(`${root}/${FILE}`), id, at)
    if (found && (id !== signed.id || at - signed.at >= SIGN_MS)) {
      signed = { id, at }
      void $.fs.write(`${root}/${SIGNS}/${id}`, '').catch(() => {}) // without it the writer goes on showing them itself
    }
  } catch {
    // no file, or one that is just being written
  }
  if (!found) {
    looks = isThere ? 0 : 1 // just gone, or only being written: one more look at once
    jobs = []
    pc = []
  }
  isThere = found
  if (found) {
    const isNew = jobs.some((j) => !owners.has(j.key))
    const agents = isNew ? await atWork($).catch(() => []) : []
    owners = new Map(jobs.map((j) => [j.key, owners.get(j.key) ?? ownerOf(j, agents)]))
    if (isNew) await keep($)
  }
  const now = jobs.length ? JSON.stringify([pc.map((x) => [x.name, percent(x.share)]), jobs.map((j) => [j.key, coresOf(j.cores), j.waiting])]) : ''
  if (now !== last) $.ui.invalidate('ui.render')
  last = now
}

// always four cells, so nothing behind it moves
const percent = (share: number) => `${Math.round(share * 100)}%`.padStart(4)

// by the number that is shown: red only where 100 % stands, and only then the bar is full
const inkOf = (share: number): Ink['color'] => (Math.round(share * 100) >= 100 ? 'red' : Math.round(share * 100) >= 85 ? 'yellow' : 'green')
function meter(share: number): Ink {
  const all = CELLS * 8
  const n = Math.round(share * 100) >= 100 ? all : Math.min(all - 1, Math.round(share * all) || (share > 0 ? 1 : 0))
  return { text: ('█'.repeat(Math.floor(n / 8)) + (n % 8 ? STEPS[n % 8] : '')).padEnd(CELLS), color: inkOf(share), isBar: true }
}

/** "PC  cpu ██▉    48%   gpu ██▌    42%", or the numbers alone. */
function meters(all: typeof pc, hasBars: boolean): Ink[] {
  return all.flatMap(({ name, share }, i): Ink[] => [
    { text: `${i ? '   ' : 'PC  '}${name}${hasBars ? ' ' : ''}` }, ...(hasBars ? [meter(share)] : []), { text: percent(share), color: inkOf(share) },
  ])
}
export const inkLength = (all: Ink[]) => all.reduce((n, b) => n + b.text.length, 0)

/** "1.3 cores", "1.0 core". */
function coresOf(n: number | undefined, width = 0): string {
  const s = n?.toFixed(1)
  return s === undefined ? '' : `${s.padStart(width)} core${s === '1.0' ? '' : 's'}`
}
const sum = (own: Job[]) => (own.some((j) => j.cores !== undefined) ? own.reduce((n, j) => n + (j.cores ?? 0), 0) : undefined)

/** An agent's jobs as its row shows them: what runs, else what waits. */
function shownOf(): Map<string, Job[]> {
  const by = new Map<string, Job[]>()
  for (const j of [...jobs.filter((x) => x.waiting === undefined), ...jobs.filter((x) => x.waiting !== undefined)]) {
    const id = owners.get(j.key)
    const own = by.get(id ?? '')
    if (id && (!own || (own[0]!.waiting === undefined) === (j.waiting === undefined))) by.set(id, [...(own ?? []), j])
  }
  return by
}

/**
 * The jobs that are surely an agent's own (what waits only where nothing of it runs), for all agents, as they are drawn in a wide window and in ever
 * narrower ones: with bar and cores, without the bar, the name alone. Names, bars and numbers stand under each other.
 */
export function agentJobs(): { width: number; of: Map<string, Ink[]> }[] {
  const rows = [...shownOf()].map(([id, own]) => ({ id, name: own[0]!.name + (own.length > 1 ? ` +${own.length - 1}` : ''), cores: sum(own), waits: own[0]!.waiting !== undefined }))
  if (rows.length === 0) return []
  const wide = Math.max(...rows.map((r) => r.name.length))
  const digits = Math.max(...rows.map((r) => r.cores?.toFixed(1).length ?? 0))
  type Row = (typeof rows)[number]
  const forms: ((r: Row, cores: string) => Ink[])[] = [(r, cores) => [{ text: `${r.name.padEnd(wide)} ${cores}` }], (r) => [{ text: r.name }]]
  if (threads) forms.unshift((r, cores) => [{ text: `${r.name.padEnd(wide)} ` }, meter(Math.min(1, r.cores! / threads!)), { text: ` ${cores}` }])
  const drawn = (r: Row, form: (typeof forms)[number]): Ink[] =>
    r.waits ? [{ text: `${r.name.padEnd(wide)} waits` }] : r.cores === undefined ? [{ text: r.name }] : form(r, coresOf(r.cores, digits))
  return forms.map((form) => {
    const of = new Map(rows.map((r) => [r.id, drawn(r, form)]))
    return { width: Math.max(...[...of.values()].map(inkLength)), of }
  })
}

/** The line under the bar: the computer, and this session's jobs that no agent's row shows; empty for none. Narrow: the jobs go first, then the bars. */
export async function drawnJobs($: EngineInterface, room: number): Promise<Ink[]> {
  if (jobs.length === 0) return []
  const hasRows = await read($, listOn)
  const drawn = new Set(hasRows ? (await $.agent.list().catch(() => [])).filter((a) => a.hasRow && BUSY.has(a.status)).map((a) => a.id) : [])
  const shown = shownOf()
  const loose = jobs.filter((j) => {
    const id = owners.get(j.key) ?? ''
    return !drawn.has(id) || !shown.get(id)?.includes(j)
  })
  const pieces = [...loose.filter((j) => j.waiting === undefined).map((j) => `${j.name} ${coresOf(j.cores)}`.trimEnd()), ...loose.filter((j) => j.waiting !== undefined).map((j) => `${j.name} waits ${j.waiting}`.trimEnd())]
  let head = meters(pc, true)
  if (inkLength(head) > room) {
    let n = pc.length
    do head = meters(pc.slice(0, n), false)
    while (inkLength(head) > room && --n > 0)
    return head
  }
  const free = room - inkLength(head)
  let out = ''
  for (let i = 0; i < pieces.length; i++) {
    const dot = head.length || i ? ' · ' : ''
    const rest = pieces.length - i - 1
    if ((out + dot + pieces[i] + (rest ? ` · +${rest}` : '')).length > free) {
      if ((out + dot).length + `+${pieces.length - i}`.length <= free) out += `${dot}+${pieces.length - i}`
      break
    }
    out += dot + pieces[i]
  }
  return out ? [...head, { text: out }] : head
}

export const registerJobs: Register = (on) => {
  on('tool.call', { tool: ['Bash', 'PowerShell', 'Monitor'] }, async ($, e, next) => {
    const c: SentCommand = { owner: e.agentId ?? '', text: plain(String((e as { command?: unknown }).command ?? '')), at: await $.clock.now() }
    commands = [...commands.slice(1 - COMMANDS), c]
    await keep($)
    let isLeft = false // still runs in the background
    try {
      const res = await next(e)
      isLeft = e.tool === 'Monitor' || !!(res.result as { backgroundTaskId?: string } | undefined)?.backgroundTaskId
      return res
    } finally {
      if (!isLeft) {
        c.ended = await $.clock.now()
        await keep($)
      }
    }
  })
}
