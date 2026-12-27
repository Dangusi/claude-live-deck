import { expect, test } from 'claude-code/testing'

import { bar, begin, end, endWaiting, engine, files, inks, NOW, reads, rowInks, rowOf, run, start, step, tool, written } from './testkit.js'
import type { World } from './testkit.js'

// live-deck-jobs.json, written by another tool that measures: the job stands in the row of the agent that started it,
// everything else on one line under the bar; without the file, or with an old one, nothing changes.

const S = 1000
const MIN = 60_000
const bg = (command: string) => ({ command, run_in_background: true })
const secs = (w: World) => w.clock.now() / S
const cost = { cost: { usd: 9.77 }, model: 'claude-opus-5-6', effort: 'high' }
type J = Record<string, unknown>
const job = (w: World, name: string, over: J = {}): J => ({ session: 's-now', name, command: `--name ${name}`, since: secs(w), cores: 1.3, ...over })
async function put(w: World, jobs: J[], over: J = {}) {
  files.jobs = { t: secs(w), pc: { cpu: 0.48, gpu: 0.42 }, jobs, ...over }
  await w.clock.advance(30 * S) // a file that was not there is looked for this often
  files.jobs = { t: secs(w), pc: { cpu: 0.48, gpu: 0.42 }, jobs, ...over }
  await w.clock.advance(5 * S)
}
const line = async ($: any, columns = 120) => /PC .*$/.exec((await bar($, { columns })).join(''))?.[0] ?? ''
const PC = 'PC  cpu ██▉    48%   gpu ██▌    42%' // 6 cells of 8 steps on a dim ground
const TRACK = '#3a3a3a'

async function two($: any, w: World) {
  await start($)
  await begin($, w, 'a', { tokenCount: 436_000, ...cost })
  await begin($, w, 'b', { tokenCount: 227_000, ...cost, cost: { usd: 12.86 } })
}

test('two agents, a job each: each row shows its own, in the same column; the bar only the PC', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await two($, w)
  await tool($, 'a', 'Bash', bg('cd /x && python q.py run --mb 900 --name render -- node render.js'))
  await tool($, 'b', 'PowerShell', bg("python q.py run --name='page-pictures' -- node p.js"))
  await put(w, [job(w, 'render'), job(w, 'page-pictures', { cores: 1.02 })])
  const a = await rowOf($, w, 'a')
  const b = await rowOf($, w, 'b')
  expect(a).toContain('ctx 436k · $9.77')
  expect(a).toMatch(/\$9\.77  · render        1\.3 cores$/) // one cell more than the wider price needs
  expect(b).toMatch(/\$12\.86 · page-pictures 1\.0 core$/)
  expect(a.indexOf('render')).toBe(b.indexOf('page-pictures'))
  expect(await line($)).toBe(PC)
})
test('waiting for its job: the job itself stands there instead; the cache stays', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  await begin($, w, 'a', { tokenCount: 50_000, ...cost, lastRequest: { at: NOW, model: 'claude-opus-5-6', effort: 'high', cacheTtl: '1h' } })
  await step($, w, 'a', 50_000, '1h')
  await tool($, 'a', 'Bash', bg('q run --name render'))
  await endWaiting($, w, 'a', ['q run --name render'])
  await put(w, [job(w, 'render')])
  const s = await rowOf($, w, 'a')
  expect(s).toMatch(/cache 59m · render 1\.3 cores$/)
  expect(s).not.toContain('waiting')
})
test('narrow: the job goes first, whole, and the row is as before', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await two($, w)
  await tool($, 'a', 'Bash', bg('q run --name render'))
  const before = await rowOf($, w, 'a', 84)
  await put(w, [job(w, 'render')])
  expect(await rowOf($, w, 'a', 84)).toBe(before)
  expect(before).toContain('$9.77')
  expect(await rowOf($, w, 'a', 100)).toContain('render 1.3 cores')
})
test('not sure who started it: no row shows it, the line under the bar does', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await two($, w)
  await tool($, 'a', 'Bash', bg('q run --name same'))
  await tool($, 'b', 'Bash', bg('q run --name same'))
  await tool($, 'a', 'Bash', bg('q run --name render2')) // another name that begins alike
  await tool($, 'b', 'Bash', bg('sh all.sh')) // starts "hidden" from a script
  await tool($, undefined, 'Bash', bg('q run --name mine')) // the main conversation
  await put(w, [job(w, 'same'), job(w, 'render'), job(w, 'hidden'), job(w, 'mine'), job(w, 'plain', { command: undefined })])
  for (const id of ['a', 'b']) expect(await rowOf($, w, id)).not.toContain('core')
  const s = await line($, 160)
  for (const name of ['same', 'render', 'hidden', 'mine', 'plain']) expect(s).toContain(`${name} 1.3 cores`)
})
test('a command that came after the job, or was over before it, did not start it', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await two($, w)
  await tool($, 'b', 'Bash', { command: 'grep "run --name render" log' }) // over at once
  await w.clock.advance(10 * S)
  await tool($, 'a', 'Bash', bg('q run --name render'))
  const jobs = [job(w, 'render')]
  await w.clock.advance(5 * S)
  await tool($, 'b', 'Monitor', { command: 'watch "run --name render"' })
  await put(w, jobs)
  expect(await rowOf($, w, 'a')).toContain('render 1.3 cores')
  expect(await rowOf($, w, 'b')).not.toContain('render')
  await tool($, 'b', 'Bash', bg('q run --name render')) // the link stays
  await put(w, jobs)
  expect(await rowOf($, w, 'a')).toContain('render 1.3 cores')
})
test('several jobs of one agent: the first by name, all cores together', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await two($, w)
  await tool($, 'a', 'Bash', bg('q run --name one'))
  await tool($, 'a', 'Bash', bg('q run --name two'))
  await put(w, [job(w, 'two', { since: secs(w) + 1, cores: 2 }), job(w, 'one')])
  expect(await rowOf($, w, 'a')).toContain('one +1 3.3 cores')
})
test('a job that waits stands under the bar, whoever started it; a linked one whose agent is gone too', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await two($, w)
  await tool($, 'a', 'Bash', bg('q run --name render'))
  await tool($, 'b', 'Bash', bg('q run --name page'))
  await put(w, [job(w, 'render'), job(w, 'page', { cores: undefined, waiting: 'for a free core' })])
  expect(await line($)).toBe(`${PC} · page waits for a free core`)
  expect(await rowOf($, w, 'b')).not.toContain('page')
  await end($, w, 'a')
  expect(await line($)).toContain('render 1.3 cores')
})
test('list off: the engine draws the rows, so every job stands under the bar', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await two($, w)
  await tool($, 'a', 'Bash', bg('q run --name render'))
  await put(w, [job(w, 'render')])
  await run($, 'list off')
  expect(await line($)).toContain('render 1.3 cores')
})
test('no file, an old one, nonsense, another session: nothing changes', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await two($, w)
  await tool($, 'a', 'Bash', bg('q run --name render'))
  const row = await rowOf($, w, 'a')
  const plain = await bar($)
  await w.clock.advance(10 * MIN)
  expect(reads.jobs <= 22).toBe(true) // looked for every 30 s, not more
  await put(w, [job(w, 'render')])
  expect(await rowOf($, w, 'a')).toContain('render')
  await w.clock.advance(2 * MIN) // nobody writes any more
  expect(await rowOf($, w, 'a')).toBe(row)
  expect(await bar($)).toEqual(plain)
  for (const bad of ['{"t": 1', '[]', 'null', { t: 'x', jobs: 3 }, { t: secs(w) + 40, jobs: [null, 5, { session: 's-now' }, { session: 's-now', name: 7 }], pc: 'x' }]) {
    files.jobs = bad
    await w.clock.advance(35 * S)
    expect(await rowOf($, w, 'a')).toBe(row)
    expect(await bar($)).toEqual(plain)
  }
  await put(w, [job(w, 'render', { session: 'other' })])
  expect(await rowOf($, w, 'a')).toBe(row)
  expect(await bar($)).toEqual(plain)
})
test('the line under the bar keeps to its width', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  await put(w, Array.from({ length: 12 }, (_, i) => job(w, `long-job-name-${i}`)))
  const s = await line($, 80)
  expect(s.length <= 78).toBe(true)
  expect(s).toMatch(/ · long-job-name-0 1\.3 cores · \+11$/)
  expect(await line($, 40)).toBe(PC) // the jobs go first
  expect(await line($, 34)).toBe('PC  cpu 48%   gpu 42%') // then the bars; the numbers stay
  expect(await line($, 20)).toBe('PC  cpu 48%')
})
test('the bars: green, yellow from 85 %, red only where 100 % stands, the rest dim; a value out of range stays in its six cells', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  const [green, yellow, red, grey] = ['#13a10e', '#c19c00', '#c50f1f', '#767676']
  const drawn = async (cpu: unknown) => {
    await put(w, [job(w, 'render')], { pc: { cpu, gpu: 0.42 } })
    const all = await inks($)
    return all.slice(all.findIndex((t) => t.text.startsWith('PC')))
  }
  const one = await drawn(0.48)
  expect(one.map((t) => t.text).join('')).toBe(`${PC} · render 1.3 cores`)
  expect(one.map((t) => t.color)).toEqual([grey, green, green, grey, green, green, grey])
  expect(one.map((t) => t.back)).toEqual([undefined, TRACK, undefined, undefined, TRACK, undefined, undefined])
  const cases: [number, string, string][] = [
    [0, '        0%', green], [0.01, '▏       1%', green], [0.6, '███▋   60%', green], [0.844, '█████▏ 84%', green],
    [0.85, '█████▏ 85%', yellow], [0.99, '█████▉ 99%', yellow], [0.996, '██████100%', red], [1, '██████100%', red], [7.3, '██████100%', red], [-2, '        0%', green],
  ]
  for (const [v, text, ink] of cases) {
    const all = await drawn(v)
    const s = all.map((t) => t.text).join('')
    expect(s).toBe(`PC  cpu ${text}   gpu ██▌    42% · render 1.3 cores`)
    expect(all.find((t) => t.text.includes('%'))!.color).toBe(ink)
  }
  expect((await drawn('many')).map((t) => t.text).join('')).toBe('PC  gpu ██▌    42% · render 1.3 cores')
})
test('with `threads` in the file: a bar in the row, share = cores / threads, under each other; the loose ones have none', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await two($, w)
  await tool($, 'a', 'Bash', bg('q run --name render'))
  await tool($, 'b', 'Bash', bg('q run --name page-pictures'))
  const threads = { threads: 12 }
  await put(w, [job(w, 'render', { cores: 2.4 }), job(w, 'page-pictures', { cores: 10.3 }), job(w, 'loose')], threads)
  const a = await rowOf($, w, 'a')
  const b = await rowOf($, w, 'b')
  expect(a).toMatch(/\$9\.77  · render        █▎      2\.4 cores$/)
  expect(b).toMatch(/\$12\.86 · page-pictures █████▏ 10\.3 cores$/)
  expect(await line($)).toBe(`${PC} · loose 1.3 cores`)
  const [green, yellow, red] = ['#13a10e', '#c19c00', '#c50f1f']
  const inkOf = async (id: string) => (await rowInks($, w, id)).find((t) => t.back === TRACK)?.color
  expect(await inkOf('a')).toBe(green)
  expect(await inkOf('b')).toBe(yellow)
  await put(w, [job(w, 'render', { cores: 8 }), job(w, 'page-pictures', { cores: 40 })], threads)
  expect(await inkOf('a')).toBe(green)
  expect(await inkOf('b')).toBe(red)
  expect(await rowOf($, w, 'b')).toContain('██████ 40.0 cores')
  const bars = []
  for (const cores of [0.8, 1.5, 3]) {
    await put(w, [job(w, 'render', { cores })], threads)
    bars.push((await rowInks($, w, 'a')).find((t) => t.back === TRACK)!.text)
  }
  expect(bars).toEqual(['▍     ', '▊     ', '█▌    '])
  for (const bad of [0, -4, 'many', null]) {
    await put(w, [job(w, 'render')], { threads: bad })
    expect(await rowOf($, w, 'a')).toMatch(/ · render 1\.3 cores$/)
  }
})
test('narrow: the bar leaves first, then the cores, then the name, in all rows alike', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await two($, w)
  await tool($, 'a', 'Bash', bg('q run --name render'))
  await tool($, 'b', 'Bash', bg('q run --name page-pictures'))
  const before = [await rowOf($, w, 'a', 82), await rowOf($, w, 'b', 82)]
  // cores of 1.0 are one letter shorter: the rows change together all the same
  await put(w, [job(w, 'render', { cores: 1 }), job(w, 'page-pictures', { cores: 2.4 })], { threads: 12 })
  const seen: string[] = []
  for (let columns = 125; columns >= 82; columns--) {
    const kinds = []
    for (const id of ['a', 'b']) {
      const s = await rowOf($, w, id, columns)
      expect(s.length <= columns).toBe(true)
      kinds.push(/[▏▎▍▌▋▊▉█]/.test(s) ? 'bar' : s.includes(' core') ? 'cores' : /render|page/.test(s) ? 'name' : 'none')
    }
    expect(kinds[0]).toBe(kinds[1])
    if (seen[seen.length - 1] !== kinds[0]) seen.push(kinds[0]!)
  }
  expect(seen).toEqual(['bar', 'cores', 'name', 'none'])
  expect([await rowOf($, w, 'a', 82), await rowOf($, w, 'b', 82)]).toEqual(before)
})
test('a sign for the writer that this session is drawn: once a minute while there is a file, else nothing is written', { timeoutMs: 60_000 }, async ($, on) => {
  const w = engine(on)
  await start($)
  await w.clock.advance(5 * MIN)
  expect(written).toHaveLength(0)
  await put(w, []) // the file is there, without a job of this session
  expect(written.map((x) => x.path)).toEqual(['C:/Users/me/.claude/live-deck-jobs/s-now'])
  for (let i = 0; i < 10; i++) await put(w, [])
  expect(written.length >= 5 && written.length <= 7).toBe(true) // 35 s each
  const n = written.length
  await w.clock.advance(10 * MIN) // the writer is gone
  expect(written.length - n <= 2).toBe(true)
})
