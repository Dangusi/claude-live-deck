import type { EngineInterface } from 'claude-code'

// What all sessions on this computer have cost since the mod was installed. Each session keeps its own entry
// ("cost:<session id>", never made smaller), so two windows never write over each other and a resumed session is
// not counted twice. Nothing leaves the computer.
// Whoever adds up more than this computer can write { "usd": 1234.5 } to live-deck-total.json in the Claude folder
// (~/.claude); that number is shown instead.

const PREFIX = 'cost:'
const BEFORE_KEY = 'spentBefore' // set by hand: what was spent before the mod
const FILE = 'live-deck-total.json'
const REREAD_MS = 60_000

let others = 0
let before = 0
let fromFile: number | undefined
let readAt = -Infinity
let mine = 0
let session = ''
let isReading = false

const amount = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)

/** Where Claude Code keeps its files (~/.claude); '' when not known. */
export async function claudeFolder($: EngineInterface): Promise<string> {
  // <the Claude folder>/projects/<project>/<session>.jsonl
  return /^(.*)[\\/]projects[\\/][^\\/]+[\\/][^\\/]+$/.exec((await $.session.info()).transcriptPath)?.[1] ?? ''
}

async function reread($: EngineInterface, now: number) {
  if (isReading || now - readAt < REREAD_MS) return
  isReading = true
  readAt = now
  try {
    let sum = 0
    for (const key of await $.store.keys()) if (key.startsWith(PREFIX) && key !== PREFIX + session) sum += amount(await $.store.get(key))
    others = sum
    before = amount(await $.store.get(BEFORE_KEY))
  } catch {
    // keep what was read last
  }
  try {
    const root = await claudeFolder($)
    const file = root ? (JSON.parse(await $.fs.read(`${root}/${FILE}`)) as { usd?: unknown }) : undefined
    fromFile = file ? amount(file.usd) || undefined : undefined
  } catch {
    fromFile = undefined
  }
  isReading = false
}

/** Called when the numbers of the session moved: writes this session's cost down and reads the others again. */
export async function note($: EngineInterface, usd: number | undefined, now: number) {
  try {
    const id = await $.session.id()
    if (id !== session) {
      session = id
      mine = amount(await $.store.get(PREFIX + id))
      readAt = -Infinity
    }
    if (usd !== undefined && usd > mine + 0.001) {
      mine = usd
      await $.store.set(PREFIX + id, Math.round(usd * 1e4) / 1e4)
    }
  } catch {
    // the total waits for the next time
  }
  await reread($, now)
}

export const total = (): number => fromFile ?? before + others + mine

export async function setBefore($: EngineInterface, usd: number) {
  await $.store.set(BEFORE_KEY, usd)
  before = usd
}
