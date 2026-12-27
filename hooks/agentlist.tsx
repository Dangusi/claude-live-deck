import { atom, read } from 'claude-code'
import type { Register } from 'claude-code'

import { fit, isCold, pieces } from './memory.js'

// The agent list under the prompt: who it is, its task, and on the same row its model, context, cost and cache.
// "Reviewer · Check the login flow     Opus 5.6 high · ctx 327k · $7.96 · waiting · cache 39m"; an agent whose
// cache ran out is red and says what its next step costs before it does anything.

const listOn = atom({ plugin: 'live-deck', key: 'list' } as const, true)
const money = atom({ plugin: 'live-deck', key: 'money' } as const, 'usd')

const NAME_CELLS = 44 // the name column, so that the numbers stand under each other
const TASK_CHARS = 30
export const REDRAW_MS = 30_000 // register.tsx redraws the rows this often: the minutes run on while an agent waits

// Types whose name says nothing beside the task, or has plainer words.
const PLAIN: Record<string, string> = {
  claude: '', 'general-purpose': '', fork: '', teammate: '',
  'web-fetch': 'Web reader', Explore: 'Searcher', Plan: 'Planner',
  'claude-code-guide': 'Claude Code help', 'statusline-setup': 'Status line setup',
}
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()
const cap = (s: string) => (s.length <= 3 ? s.toUpperCase() : s.charAt(0).toUpperCase() + s.slice(1))

/** "shop-worker" -> "Shop", "shop-reviewer" -> "Shop check"; a task that opens with a role keeps the project only. */
export function whoOf(type: string, task: string): string {
  if (Object.prototype.hasOwnProperty.call(PLAIN, type)) return PLAIN[type]!
  const m = /^(.+)-(worker|reviewer)$/.exec(type)
  if (!m) return cap(type.replace(/[-_:]+/g, ' '))
  const project = cap(m[1]!.replace(/-/g, ' '))
  return m[2] === 'worker' || /^\p{Lu}[\p{L}\d ._-]{1,24}: /u.test(task) ? project : `${project} check`
}

/** The task in at most 30 characters, cut at a whole word, without (codes). */
export function shortTask(s: string): string {
  const t = oneLine(s.replace(/\([^)]*\)/g, ''))
  if (t.length <= TASK_CHARS) return t
  const cut = t.slice(0, TASK_CHARS)
  const space = cut.lastIndexOf(' ')
  return (space > 12 ? cut.slice(0, space) : cut).replace(/( (and|of|the|to|for|from|in|on|with|a))+$/i, '').replace(/[ ,:;.-]+$/, '') + '…'
}

function clip(s: string, n: number): string {
  const c = [...s]
  return c.length <= n ? s : n < 2 ? '' : c.slice(0, n - 1).join('').trimEnd() + '…'
}

export const registerAgentList: Register = (on) => {
  on('ui.render', { component: 'AgentRow' }, async ($, e, next) => {
    const p = e.props
    if (e.surface !== 'terminal' || p.isHidden || p.body !== undefined || !(await read($, listOn))) return next(e)
    await next(e)
    const { Box, Text } = $.ui.resolve(e)
    const now = await $.clock.now()
    const task = oneLine(p.description)
    const who = whoOf(p.type, task)
    const red = isCold(p, now) ? ('red' as const) : undefined
    const width = Math.max(20, (p.columns ?? 100) - (p.parentId ? 2 : 0))
    const numbers = fit(pieces(p, now, await read($, money)), Math.max(9, width - 24))
    const length = numbers.map((n) => n.text).join(' · ').length
    const nameWidth = Math.max(10, Math.min(NAME_CELLS, width - length - 1))
    const head = who && nameWidth > 24 ? `${who} · ` : ''
    const title = clip(shortTask(task) || who || p.type, Math.max(4, nameWidth - head.length - 2))
    return (
      <Box width={width}>
        <Box width={nameWidth}>
          {head ? <Text color={red ?? 'cyan'}>{head}</Text> : null}
          <Text bold color={red}>
            {title}
          </Text>
        </Box>
        {numbers.map((n, i) => (
          <Text key={`n${i}`} color={n.color} dimColor={!n.color}>
            {(i ? ' · ' : '') + n.text}
          </Text>
        ))}
      </Box>
    )
  })
}
