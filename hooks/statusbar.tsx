import { atom, read } from 'claude-code'
import type { Register } from 'claude-code'

import { drawnJobs } from './measured.js'
import { INK, modelName, price, TRACK } from './memory.js'
import type { Piece } from './memory.js'
import { drawnRest } from './resting.js'
import { note, total } from './total.js'
import type { Money } from '../types'

// The status bar under the prompt. A status line of one's own (a `statusLine` command) stays unless the person
// chose otherwise; this mod only draws and never edits a setting, so `/live-deck bar mine` brings theirs back.
// Under it, one line of the jobs another tool measures (measured.ts), and one dim line of the agents that rest (resting.ts); it belongs to the agent list and is there without the bar.
// "Opus 5.6 high · ctx 643k 64% · cache 58m · 5h ████│▓▓▓ 47% · week █████│▒▒ 65% ↻ Thu 15:00 ✓○○○ · $23.54 Σ$1,240"

const listOn = atom({ plugin: 'live-deck', key: 'list' } as const, true)
const barMode = atom({ plugin: 'live-deck', key: 'bar' } as const, 'auto')

// Whether a status line of one's own was seen (its command printed something); a drawing may not write state.
let ownSeen = false
export const hasOwnLine = () => ownSeen
const money = atom({ plugin: 'live-deck', key: 'money' } as const, 'usd')
const plan = atom({ plugin: 'live-deck', key: 'plan' } as const, '')
const effortNow = atom({ plugin: 'live-deck', key: 'effort' } as const, '')

const CELLS = 8
const HOUR = 3_600_000
const WINDOWS: Record<string, { label: string; ms: number }> = {
  five_hour: { label: '5h', ms: 5 * HOUR },
  seven_day: { label: 'week', ms: 7 * 24 * HOUR },
}
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export type Bit = Pick<Piece, 'text' | 'color'> & { bold?: boolean }
export type Group = { bits: Bit[]; drop: number } // drop: 1 goes first when the window is narrow
type Usage = {
  context: { tokens?: number; percent?: number }
  rateLimits: { kind: string; percentUsed: number; resetsAt?: string }[]
  cost?: { usd: number }
  promptCache?: { isWarm: boolean; expiresAt?: number; ttl: '5m' | '1h'; recacheTokens?: number }
}

/** A limit as a bar of 8 cells; the │ stands where you would be if you used it evenly. */
export function meter(used: number, resetsAt: number | undefined, windowMs: number, now: number): Bit[] {
  const full = Math.max(0, Math.min(CELLS, Math.round((used / 100) * CELLS)))
  const gone = resetsAt === undefined ? undefined : 1 - (resetsAt - now) / windowMs
  const mark = gone === undefined || gone < 0 || gone > 1 ? -1 : Math.min(CELLS - 1, Math.floor(gone * CELLS))
  const bits: Bit[] = []
  const put = (text: string, color?: Piece['color']) => {
    const last = bits[bits.length - 1]
    if (last && last.color === color && !last.bold) last.text += text
    else bits.push(color ? { text, color } : { text })
  }
  for (let i = 0; i < CELLS; i++) {
    if (i === mark) bits.push({ text: '│', bold: true })
    if (i < full) put('█', used >= 90 ? 'red' : 'green')
    else put('▓', 'grey')
  }
  return bits
}

/** The weekly resets of the plan's month: done and still to come, counted from the day the plan was bought. */
export function resets(bought: string, next: number, now: number): { done: number; left: number } | undefined {
  const from = new Date(bought)
  if (!bought || Number.isNaN(from.getTime()) || from.getTime() > now) return undefined
  const month = (n: number) => {
    const d = new Date(from)
    d.setDate(1)
    d.setMonth(from.getMonth() + n)
    d.setDate(Math.min(from.getDate(), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()))
    return d.getTime()
  }
  let n = 0
  while (month(n + 1) <= now) n++
  const week = 7 * 24 * HOUR
  let done = 0
  let left = 0
  for (let t = next - week; t >= month(n); t -= week) done++
  for (let t = next; t < month(n + 1); t += week) left++
  return { done, left }
}

export function groups(u: Usage, model: string, effort: string, now: number, m: Money, spent = 0, bought = ''): Group[] {
  const out: Group[] = [{ bits: [{ text: modelName(model), color: 'cyan', bold: true }, ...(effort ? [{ text: ` ${effort}`, color: 'blue' as const }] : [])], drop: 9 }]
  const { tokens, percent } = u.context
  if (tokens) {
    const color = (percent ?? 0) >= 80 ? 'red' : (percent ?? 0) >= 50 ? 'yellow' : 'green'
    out.push({ bits: [{ text: 'ctx ' }, { text: `${Math.floor(tokens / 1000)}k`, color }, { text: ` ${Math.round(percent ?? 0)}%` }], drop: 8 })
  }
  const c = u.promptCache
  if (c?.expiresAt !== undefined) {
    const ms = c.expiresAt - now
    if (ms > 0) out.push({ bits: [{ text: 'cache ' }, ms <= Math.min(600_000, c.ttl === '5m' ? 60_000 : 600_000) ? { text: `${Math.ceil(ms / 60_000)}m`, color: 'yellow' } : { text: `${Math.ceil(ms / 60_000)}m` }], drop: 4 })
    else out.push({ bits: [{ text: 'cache cold', color: 'red' }], drop: 5 })
  }
  for (const r of u.rateLimits) {
    const w = WINDOWS[r.kind]
    if (!w) continue
    const at = r.resetsAt ? Date.parse(r.resetsAt) : NaN
    const resetAt = Number.isNaN(at) ? undefined : at
    const color = r.percentUsed >= 90 ? 'red' : r.percentUsed >= 60 ? 'yellow' : 'green'
    const bits: Bit[] = [{ text: `${w.label} ` }, ...meter(r.percentUsed, resetAt, w.ms, now), { text: ` ${Math.round(r.percentUsed)}%`, color }]
    if (resetAt !== undefined) {
      const d = new Date(resetAt)
      const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      bits.push({ text: ` ↻ ${r.kind === 'seven_day' ? `${DAYS[d.getDay()]} ` : ''}${time}` })
      const r7 = r.kind === 'seven_day' ? resets(bought, resetAt, now) : undefined
      if (r7 && r7.done + r7.left > 0) bits.push({ text: ` ${'✓'.repeat(r7.done)}`, color: 'green' }, { text: '○'.repeat(r7.left) })
    }
    out.push({ bits, drop: r.kind === 'seven_day' ? 7 : 6 })
  }
  if (u.cost) out.push({ bits: [{ text: price(u.cost.usd, m), color: 'green' }], drop: 3 })
  if (spent > (u.cost?.usd ?? 0) + 0.005) out.push({ bits: [{ text: `Σ${price(spent, m)}` }], drop: 2 })
  return out
}

const lengthOf = (g: Group[]) => g.reduce((n, x) => n + x.bits.reduce((k, b) => k + b.text.length, 0), 0) + 3 * Math.max(0, g.length - 1)

export function fitGroups(all: Group[], room: number): Group[] {
  let out = all
  while (out.length > 1 && lengthOf(out) > room) {
    const least = Math.min(...out.map((g) => g.drop))
    out = out.filter((g) => g.drop !== least)
  }
  return out
}

export const registerStatusBar: Register = (on) => {
  on('session.measure', async ($, e, next) => {
    await note($, e.cost?.usd, await $.clock.now())
    $.ui.invalidate('ui.render')
    return next(e)
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const own = e.props.text !== null
    ownSeen = own
    const mode = await read($, barMode)
    const isBoth = own && mode === 'both'
    const hasBar = !(mode === 'off' || e.props.isManaged || (own && mode === 'auto') || e.props.maxRows < (isBoth ? 2 : 1))
    const hasOwn = own && (isBoth || !hasBar)
    // the lines under it take only rows nobody else needs
    const taken = (hasBar ? 1 : 0) + (hasOwn ? e.props.text!.trimEnd().split('\n').length : 0)
    const jobs = e.props.maxRows > taken ? await drawnJobs($, e.props.columns - 2) : []
    const rest = e.props.maxRows > taken + (jobs.length ? 1 : 0) && (await read($, listOn)) ? await drawnRest($, e.props.columns - 2) : ''
    if (!hasBar && !jobs.length && !rest) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const jobsRow = jobs.length ? (
      <Box key="jobs">
        {jobs.map((b, i) => (
          <Text key={`j${i}`} color={INK[b.color ?? 'grey']} backgroundColor={b.isBar ? TRACK : undefined} wrap="truncate-end">
            {b.text}
          </Text>
        ))}
      </Box>
    ) : null
    const restRow = rest ? (
      <Text key="resting" color={INK.grey} wrap="truncate-end">
        {rest}
      </Text>
    ) : null
    if (!hasBar) {
      return (
        <Box flexDirection="column">
          {own ? await next(e) : null}
          {jobsRow}
          {restRow}
        </Box>
      )
    }
    const all = groups(await $.session.usage(), await $.session.model(), await read($, effortNow), await $.clock.now(), await read($, money), total(), await read($, plan))
    const shown = fitGroups(all, Math.max(10, e.props.columns - 2))
    const bar = (
      <Box>
        {shown.flatMap((g, i) => [
          ...(i ? [<Text key={`dot${i}`} color={INK.grey}>{' · '}</Text>] : []),
          ...g.bits.map((b, k) => (
            <Text key={`g${i}b${k}`} color={b.color ? INK[b.color] : b.bold ? undefined : INK.grey} bold={b.bold}>
              {b.text}
            </Text>
          )),
        ])}
      </Box>
    )
    if (!isBoth && !jobs.length && !rest) return bar
    return (
      <Box flexDirection="column">
        {bar}
        {jobsRow}
        {restRow}
        {isBoth ? await next(e) : null}
      </Box>
    )
  })
}
