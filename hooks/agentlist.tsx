import { atom, read } from 'claude-code'
import type { Register } from 'claude-code'

import { agentJobs, inkLength } from './measured.js'
import type { Ink } from './measured.js'
import { fit, INK, isCold, pieces, TRACK } from './memory.js'
import type { Agent, Piece } from './memory.js'
import { oneLine, shortTask, whoOf } from './names.js'

// The agent list under the prompt: who it is, its task, and on the same row its model, context, cost and cache.
// "Reviewer · Check the login flow     Opus 5.6 high · ctx 327k · $7.96 · waiting · cache 39m"; an agent whose
// cache ran out is red and says what its next step costs before it does anything. Where another tool measures jobs
// (measured.ts), its own running one stands at the end: "… · $7.96 · render ▋ 1.3 cores".

const listOn = atom({ plugin: 'live-deck', key: 'list' } as const, true)
const resting = atom({ plugin: 'live-deck', key: 'resting' } as const, {})
const money = atom({ plugin: 'live-deck', key: 'money' } as const, 'usd')

const NAME_CELLS = 44 // the name column, so that the numbers stand under each other
export const REDRAW_MS = 30_000 // register.tsx redraws the rows this often: the minutes run on while an agent waits

function clip(s: string, n: number): string {
  const c = [...s]
  return c.length <= n ? s : n < 2 ? '' : c.slice(0, n - 1).join('').trimEnd() + '…'
}

const lengthOf = (all: Piece[]) => all.map((n) => n.text).join(' · ').length

export const registerAgentList: Register = (on) => {
  on('ui.render', { component: 'AgentRow' }, async ($, e, next) => {
    const p = e.props
    if (e.surface !== 'terminal' || p.isHidden || p.body !== undefined || !(await read($, listOn))) return next(e)
    await next(e)
    const { Box, Text } = $.ui.resolve(e)
    const now = await $.clock.now()
    const task = oneLine(p.description)
    const who = whoOf(p.type, task)
    const red = isCold(p, now) ? INK.red : undefined
    const width = Math.max(20, (p.columns ?? 100) - (p.parentId ? 2 : 0))
    const paid = await read($, money)
    let numbers = fit(pieces(p, now, paid, (await read($, resting))[p.id]?.job?.since), Math.max(9, width - 24))
    let job: Ink[] = []
    const forms = agentJobs()
    if (forms[0]?.of.has(p.id)) {
      // all jobs start in one column: after the longest numbers among the agents that have one
      const beside = (a: Agent): Piece[] => pieces(a, now, paid, undefined, true)
      const others = (await $.agent.list().catch(() => [])).filter((a) => a.id !== p.id && a.hasRow && a.status !== 'completed' && forms[0]!.of.has(a.id))
      const at = Math.max(...[p, ...others].map((a) => lengthOf(beside(a))))
      // the first thing to go when narrow, and it never takes a cell from another column
      const form = forms.find((f) => NAME_CELLS + at + 3 + f.width < width)
      if (form) {
        numbers = beside(p)
        job = [{ text: `${' '.repeat(at - lengthOf(numbers))} · ` }, ...form.of.get(p.id)!]
      }
    }
    const length = lengthOf(numbers) + inkLength(job)
    const nameWidth = Math.max(10, Math.min(NAME_CELLS, width - length - 1))
    const head = who && nameWidth > 24 ? `${who} · ` : ''
    const title = clip(shortTask(task) || who || p.type, Math.max(4, nameWidth - head.length - 2))
    return (
      <Box width={width}>
        <Box width={nameWidth}>
          {head ? <Text color={red ?? INK.blue}>{head}</Text> : null}
          <Text bold color={red}>
            {title}
          </Text>
        </Box>
        {numbers.map((n, i) => (
          <Text key={`n${i}`} color={INK[n.color ?? 'grey']}>
            {(i ? ' · ' : '') + n.text}
          </Text>
        ))}
        {job.map((b, i) => (
          <Text key={`j${i}`} color={INK[b.color ?? 'grey']} backgroundColor={b.isBar ? TRACK : undefined}>
            {b.text}
          </Text>
        ))}
      </Box>
    )
  })
}
