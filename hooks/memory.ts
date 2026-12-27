// What stands behind an agent's name in the agent list: model, effort, context, cost, and its prompt cache.
// The cache keeps the agent's context ready for a time after each request (5 minutes or 1 hour). Once it has run
// out the agent is "cold": its next step writes the whole context again, at the price shown.

import type { Money } from '../types'

const EUR_PER_USD = 0.92 // a fixed, rough rate
// dollars per million tokens for writing the context again: [5-minute cache, 1-hour cache]; others count as Opus 5.6
const WRITE: Record<string, [number, number]> = {
  'claude-opus-5-6': [5, 8], 'claude-opus-5-5': [5, 8], 'claude-sonnet-5-6': [2.5, 4], 'claude-sonnet-5-5': [2.5, 4],
  'claude-fable-5-2': [10, 16], 'claude-haiku-5-5': [0.125, 0.2],
}
// The inks, as plain terminal colours: Claude Code draws the words "green" or "red" in muted shades of its own.
export const INK = { red: '#c50f1f', yellow: '#c19c00', green: '#13a10e', cyan: '#61d6d6', blue: '#3a96dd', grey: '#767676' }
export type Ink = keyof typeof INK
export type Piece = { text: string; color?: Ink; drop: number } // drop: 1 goes first when narrow
export type Agent = {
  status: string; tokenCount: number; model?: string; effort?: string | number
  lastRequest?: { at: number; model: string; effort?: string | number; cacheTtl?: '5m' | '1h' }
  cost?: { usd: number }
}

export function modelName(id: string | undefined): string {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/.exec(id ?? '')
  return m ? `${m[1]!.charAt(0).toUpperCase()}${m[1]!.slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : (id ?? '').replace('claude-', '')
}
const comma = (n: number) => n.toFixed(2).replace(/\B(?=(\d{3})+(?=\.))/g, ',')
export const price = (usd: number, money: Money) => (money === 'eur' ? `€${comma(usd * EUR_PER_USD)}` : `$${comma(usd)}`)

/** Milliseconds until the prompt cache runs out; 0 or less = cold; undefined = not known. */
export function left(a: Agent, now: number): number | undefined {
  const r = a.lastRequest
  return r?.cacheTtl ? r.at + (r.cacheTtl === '1h' ? 3_600_000 : 300_000) - now : undefined
}
export const isCold = (a: Agent, now: number) => (left(a, now) ?? 1) <= 0

export function pieces(a: Agent, now: number, money: Money): Piece[] {
  const id = a.lastRequest?.model ?? a.model
  const effort = a.lastRequest?.effort ?? a.effort
  const out: Piece[] = []
  if (id) out.push({ text: [modelName(id), effort].filter(Boolean).join(' '), color: 'cyan', drop: 1 })
  const n = a.tokenCount
  out.push({ text: `ctx ${Math.floor(n / 1000)}k`, color: n >= 500_000 ? 'red' : n >= 300_000 ? 'yellow' : 'green', drop: 4 })
  if (a.cost) out.push({ text: price(a.cost.usd, money), color: 'green', drop: 3 })
  if (a.status === 'waiting') out.push({ text: 'waiting', drop: 2 })
  const ms = left(a, now)
  if (ms !== undefined && ms <= 0) {
    const w = WRITE[/^claude-[a-z]+-\d+(-\d{1,2})?(?!\d)/.exec(id ?? '')?.[0] ?? ''] ?? WRITE['claude-opus-5-6']!
    out.push({ text: `cold · wake ${price((n / 1e6) * w[a.lastRequest!.cacheTtl === '1h' ? 1 : 0], money)}`, color: 'red', drop: 5 })
  } else if (ms !== undefined && (a.status !== 'running' || ms <= 600_000)) {
    out.push({ text: `cache ${Math.floor(ms / 60_000)}m`, color: ms <= 600_000 ? 'yellow' : undefined, drop: 2 })
  }
  return out
}

/** Leaves out what matters least until the rest fits. */
export function fit(all: Piece[], room: number): Piece[] {
  let out = all
  while (out.length > 1 && out.map(p => p.text).join(' · ').length > room) {
    const least = Math.min(...out.map(p => p.drop))
    out = out.filter(p => p.drop !== least)
  }
  return out
}
