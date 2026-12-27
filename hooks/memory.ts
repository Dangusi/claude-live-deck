// What stands behind an agent's name in the agent list: model, effort, context, cost, and its prompt cache.
// The cache keeps the agent's context ready for a time after each request (5 minutes or 1 hour). Once it has run
// out the agent is "cold": its next step writes the whole context again, at the price shown.

import type { Money } from '../types'

const EUR_PER_USD = 0.92 // a fixed, rough rate
// Dollars per million input tokens, from https://platform.claude.com/docs/en/about-claude/pricing (read 2026-12-27).
// Writing the prompt cache costs 1.25 times that for 5 minutes and 2 times for 1 hour, on every model.
const INPUT: Record<string, number> = {
  'fable-5-2': 8, 'mythos-5-2': 8, 'fable-5-1': 10, 'mythos-5-1': 10, 'fable-5': 10, 'mythos-5': 10,
  'opus-5-6': 4, 'opus-5-5': 4, 'opus-5': 5, 'opus-4-8': 5, 'opus-4-7': 5, 'opus-4-6': 5, 'opus-4-5': 5, 'opus-4-1': 15, 'opus-4': 15,
  'sonnet-5-6': 2, 'sonnet-5-5': 2, 'sonnet-5': 2, 'sonnet-4-6': 3, 'sonnet-4-5': 3, 'sonnet-4': 3,
  'haiku-5-5': 0.1, 'haiku-4-5': 1,
}
const LONG: Record<string, number> = { 'haiku-5-5': 0.5 } // the one model that costs more for a prompt over 100,000 tokens
// The inks, as plain terminal colours: Claude Code draws the words "green" or "red" in muted shades of its own.
export const INK = { red: '#c50f1f', yellow: '#c19c00', green: '#13a10e', cyan: '#61d6d6', blue: '#3a96dd', grey: '#767676' }
export const TRACK = '#3a3a3a' // the empty part of a load bar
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

export const leftOf = (at: number, ttl: '5m' | '1h', now: number) => at + (ttl === '1h' ? 3_600_000 : 300_000) - now

/** What the next step of a cold agent costs before it does anything: its whole context written again; undefined for a model without a known price. */
export function wakeUsd(tokens: number, model: string | undefined, ttl: '5m' | '1h' | undefined): number | undefined {
  const id = /^claude-([a-z]+-\d+(?:-\d{1,2})?)(?!\d)/.exec(model ?? '')?.[1] ?? ''
  const usd = (tokens > 100_000 ? LONG[id] : undefined) ?? INPUT[id]
  return usd === undefined ? undefined : (tokens / 1e6) * usd * (ttl === '1h' ? 2 : 1.25)
}

/** Milliseconds until the prompt cache runs out; 0 or less = cold; undefined = not known. */
export function left(a: Agent, now: number): number | undefined {
  const r = a.lastRequest
  return r?.cacheTtl ? leftOf(r.at, r.cacheTtl, now) : undefined
}
export const isCold = (a: Agent, now: number) => (left(a, now) ?? 1) <= 0

/** `jobSince`: its turn ended, and a background job of its own runs since then; `isJobShown`: its row names the job. */
export function pieces(a: Agent, now: number, money: Money, jobSince?: number, isJobShown = false): Piece[] {
  const id = a.lastRequest?.model ?? a.model
  const effort = a.lastRequest?.effort ?? a.effort
  const out: Piece[] = []
  if (id) out.push({ text: [modelName(id), effort].filter(Boolean).join(' '), color: 'cyan', drop: 1 })
  const n = a.tokenCount
  out.push({ text: `ctx ${Math.floor(n / 1000)}k`, color: n >= 500_000 ? 'red' : n >= 300_000 ? 'yellow' : 'green', drop: 4 })
  if (a.cost) out.push({ text: price(a.cost.usd, money), color: 'green', drop: 3 })
  if (a.status === 'waiting' && !isJobShown) {
    const ran = jobSince === undefined ? 0 : Math.floor((now - jobSince) / 60_000)
    out.push(jobSince === undefined ? { text: 'waiting', drop: 2 } : { text: `waiting for its job${ran > 0 ? ` ${ran}m` : ''}`, drop: 3.5 })
  }
  const ms = left(a, now)
  if (ms !== undefined && ms <= 0) {
    const usd = wakeUsd(n, id, a.lastRequest!.cacheTtl)
    out.push({ text: usd === undefined ? 'cold' : `cold · wake ${price(usd, money)}`, color: 'red', drop: 5 })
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
