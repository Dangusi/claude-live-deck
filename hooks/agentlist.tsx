import { atom, read } from 'claude-code'
import type { Register } from 'claude-code'

import { fit, INK, isCold, pieces } from './memory.js'
import { oneLine, shortTask, whoOf } from './names.js'

// The agent list under the prompt: who it is, its task, and on the same row its model, context, cost and cache.
// "Reviewer · Check the login flow     Opus 5.6 high · ctx 327k · $7.96 · waiting · cache 39m"; an agent whose
// cache ran out is red and says what its next step costs before it does anything.

const listOn = atom({ plugin: 'live-deck', key: 'list' } as const, true)
const resting = atom({ plugin: 'live-deck', key: 'resting' } as const, {})
const money = atom({ plugin: 'live-deck', key: 'money' } as const, 'usd')

const NAME_CELLS = 44 // the name column, so that the numbers stand under each other
export const REDRAW_MS = 30_000 // register.tsx redraws the rows this often: the minutes run on while an agent waits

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
    const red = isCold(p, now) ? INK.red : undefined
    const width = Math.max(20, (p.columns ?? 100) - (p.parentId ? 2 : 0))
    const numbers = fit(pieces(p, now, await read($, money), (await read($, resting))[p.id]?.job?.since), Math.max(9, width - 24))
    const length = numbers.map((n) => n.text).join(' · ').length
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
      </Box>
    )
  })
}
