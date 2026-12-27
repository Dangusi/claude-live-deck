import { atom, read } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Piece } from './memory.js'
import { oneLine } from './names.js'
import { claudeFolder } from './total.js'

// How much of the computer the running commands use. The mod measures nothing and starts nothing: a tool that does
// (a job queue, a monitor of your own) may write live-deck-jobs.json into the Claude folder (~/.claude):
//   { "t": 1798405891,                                  when it was written, in seconds; over 75 s old counts as no file
//     "pc": { "cpu": 0.48, "gpu": 0.42 },               the whole computer, 0 to 1, in any words
//     "jobs": [{ "session": "<session id>", "name": "render", "cores": 1.3,
//                "since": 1798405489,                   when it was started or put in line, in seconds
//                "command": "--name render",            words that stand in the command that started it, in this order
//                "waiting": "for a free core" }] }      only for a job that has not begun
// A job stands in the row of the agent that started it, everything else on one line under the bar. The mod sees every
// command of every agent, so it is sure when `command` stands in those of one agent only, sent before the job began and
// not over by then. When it is not sure, no row claims the job.

const FILE = 'live-deck-jobs.json'
const OLD_S = 75 // a status line that writes it may run only every 30 seconds
export const READ_MS = 5_000 // Claude Code asks for the agents' rows as often
const LOOK_EVERY = 6 // no file: looked for only every sixth time
const COMMANDS = 300 // remembered, the newest
const NAME_CHARS = 24
const CELLS = 6 // of a bar
const BUSY = new Set(['pending', 'running', 'waiting', 'idle'])

type Job = { key: string; name: string; since: number; cores?: number; command?: string; waiting?: string }
type Ink = Pick<Piece, 'text' | 'color'>
type Command = { owner: string; text: string; at: number; ended?: number } // owner '' = the main conversation

const listOn = atom({ plugin: 'live-deck', key: 'list' } as const, true)

let commands: Command[] = []
let jobs: Job[] = [] // of this session
let pc: { name: string; share: number }[] = []
let owners = new Map<string, string>() // job -> the agent that started it, '' for none; decided once
let last = '' // what was read last, to draw only when it changed
let isThere = false
let looks = 0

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

function ownerOf(j: Job): string {
  if (!j.command) return ''
  const began = j.since * 1000
  // one second of room: `since` may be rounded
  const by = new Set(commands.filter((c) => c.at <= began + 1000 && (c.ended ?? Infinity) >= began - 1000 && has(c.text, j.command!)).map((c) => c.owner))
  return by.size === 1 ? [...by][0]! : ''
}

function parse(text: string, session: string, now: number): boolean {
  const d = JSON.parse(text) as { t?: unknown; pc?: unknown; jobs?: unknown } | null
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
  pc = Object.entries(d.pc && typeof d.pc === 'object' ? d.pc : {}).flatMap(([k, v]) =>
    typeof v === 'number' && Number.isFinite(v) ? [{ name: oneLine(k).slice(0, 16), share: Math.min(1, Math.max(0, v)) }] : [])
  return true
}

/** Reads the file again; draws only when something shown has changed. */
export async function readJobs($: EngineInterface) {
  if (!isThere && looks++ % LOOK_EVERY) return
  isThere = false
  try {
    const root = await claudeFolder($)
    if (root) isThere = parse(await $.fs.read(`${root}/${FILE}`), await $.session.id(), await $.clock.now())
  } catch {
    // no file, or one that is just being written
  }
  if (!isThere) {
    looks = 1
    jobs = []
    pc = []
  }
  owners = new Map(jobs.map((j) => [j.key, owners.get(j.key) ?? ownerOf(j)]))
  const now = jobs.length ? JSON.stringify([pc.map((x) => [x.name, percent(x.share)]), jobs.map((j) => [j.key, coresOf(j.cores), j.waiting])]) : ''
  if (now !== last) $.ui.invalidate('ui.render')
  last = now
}

// always four cells, so nothing behind it moves
const percent = (share: number) => `${Math.round(share * 100)}%`.padStart(4)

/** "PC  cpu ███░░░ 48%   gpu ███░░░ 42%", or the numbers alone. */
function meters(all: typeof pc, hasBars: boolean): Ink[] {
  return all.flatMap(({ name, share }, i): Ink[] => {
    const color = share >= 0.85 ? 'red' : share >= 0.6 ? 'yellow' : 'green'
    const full = Math.round(share * CELLS) || (share >= 0.01 ? 1 : 0)
    const cells: Ink[] = hasBars ? [{ text: '█'.repeat(full), color }, { text: '░'.repeat(CELLS - full) }].filter((b) => b.text) as Ink[] : []
    return [{ text: `${i ? '   ' : 'PC  '}${name}${hasBars ? ' ' : ''}` }, ...cells, { text: percent(share), color }]
  })
}
const lengthOf = (all: Ink[]) => all.reduce((n, b) => n + b.text.length, 0)

/** "1.3 cores", "1.0 core". */
function coresOf(n: number | undefined, width = 0): string {
  const s = n?.toFixed(1)
  return s === undefined ? '' : `${s.padStart(width)} core${s === '1.0' ? '' : 's'}`
}
const sum = (own: Job[]) => (own.some((j) => j.cores !== undefined) ? own.reduce((n, j) => n + (j.cores ?? 0), 0) : undefined)

/** The running jobs that are surely an agent's own, for all agents: id -> text. Names and numbers stand under each other. */
export function agentJobs(): Map<string, string> {
  const by = new Map<string, Job[]>()
  for (const j of jobs) {
    const id = j.waiting === undefined ? owners.get(j.key) : ''
    if (id) by.set(id, [...(by.get(id) ?? []), j])
  }
  const rows = [...by].map(([id, own]) => ({ id, name: own[0]!.name + (own.length > 1 ? ` +${own.length - 1}` : ''), cores: sum(own) }))
  const wide = Math.max(0, ...rows.map((r) => r.name.length))
  const digits = Math.max(0, ...rows.map((r) => r.cores?.toFixed(1).length ?? 0))
  return new Map(rows.map((r) => [r.id, `${r.name.padEnd(wide)} ${coresOf(r.cores, digits)}`.trimEnd()]))
}

/** The line under the bar: the computer, and this session's jobs that no agent's row shows; empty for none. Narrow: the jobs go first, then the bars. */
export async function drawnJobs($: EngineInterface, room: number): Promise<Ink[]> {
  if (jobs.length === 0) return []
  const hasRows = await read($, listOn)
  const drawn = new Set(hasRows ? (await $.agent.list().catch(() => [])).filter((a) => a.hasRow && BUSY.has(a.status)).map((a) => a.id) : [])
  const loose = jobs.filter((j) => j.waiting !== undefined || !drawn.has(owners.get(j.key) ?? ''))
  const pieces = [...loose.filter((j) => j.waiting === undefined).map((j) => `${j.name} ${coresOf(j.cores)}`.trimEnd()), ...loose.filter((j) => j.waiting !== undefined).map((j) => `${j.name} waits ${j.waiting}`.trimEnd())]
  let head = meters(pc, true)
  if (lengthOf(head) > room) {
    let n = pc.length
    do head = meters(pc.slice(0, n), false)
    while (lengthOf(head) > room && --n > 0)
    return head
  }
  const free = room - lengthOf(head)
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
    const c: Command = { owner: e.agentId ?? '', text: plain(String((e as { command?: unknown }).command ?? '')), at: await $.clock.now() }
    commands = [...commands.slice(1 - COMMANDS), c]
    let isLeft = false // still runs in the background
    try {
      const res = await next(e)
      isLeft = e.tool === 'Monitor' || !!(res.result as { backgroundTaskId?: string } | undefined)?.backgroundTaskId
      return res
    } finally {
      if (!isLeft) c.ended = await $.clock.now()
    }
  })
}
