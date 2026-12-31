// Where does this company stand, and what has drifted? Reads only, needs nothing but Node.
//   node check.mjs [project folder]     exit 0 = clean, 1 = something to repair
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(process.argv[2] || '.')
const wrong = []
const has = (file) => existsSync(join(root, file))
const read = (file) => has(file) ? readFileSync(join(root, file), 'utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n') : ''
const git = (dir, ...args) => {
  try { return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trimEnd() } catch { return null }
}
const lines = (text) => (text ?? '').split('\n').filter((line) => line.trim())
// The text below "## name", up to the next heading of that size. null = there is no such heading.
const section = (text, name) => {
  const all = text.split('\n')
  const from = all.findIndex((line) => line.trim().toLowerCase() === `## ${name.toLowerCase()}`)
  if (from < 0) return null
  const length = all.slice(from + 1).findIndex((line) => /^##? /.test(line))
  return all.slice(from + 1, length < 0 ? undefined : from + 1 + length).join('\n').trim()
}

if (!has('company/STATE.md') && !has('company/TODO.md')) {
  console.log(`${root} is not a company yet (no company/STATE.md).`)
  process.exit(1)
}

const FILES = ['CLAUDE.md', 'company/STATE.md', 'company/TODO.md', 'company/PRODUCT.md', 'company/PEOPLE.md', 'company/DECISIONS.md']
for (const file of FILES) if (!has(file)) wrong.push(`${file} is missing`)
const long = read('CLAUDE.md').trimEnd().split('\n').length
if (long > 80) wrong.push(`CLAUDE.md has ${long} lines, the limit is 80`)
// Every session pays for these two again. They grow fastest where they are needed most.
for (const [file, limit, help] of [['company/STATE.md', 8, 'rewrite it with what is true now, the past is in Git'], ['company/TODO.md', 25, 'slim.mjs beside this script moves long texts, Later and old Done into files of their own']]) {
  const size = Buffer.byteLength(read(file)) / 1024
  if (size > limit) wrong.push(`${file} is ${Math.ceil(size)} KB, the limit is ${limit}: ${help}`)
}

const state = read('company/STATE.md'), todo = read('company/TODO.md'), people = read('company/PEOPLE.md')
const settings = section(read('CLAUDE.md'), 'Company')

// The board
const doing = lines(section(todo, 'Doing')).filter((line) => /^- \[ \]/.test(line))
for (const name of ['Doing', 'Next', 'Waiting for the owner', 'Done']) if (section(todo, name) === null) wrong.push(`TODO.md has no section "## ${name}"`)
for (const line of doing) {
  const item = line.slice(6, 60), who = line.match(/who: *([^·|,(]+)/)?.[1].trim()
  if (!who) wrong.push(`Doing, nobody is named: "${item}"`)
  else if (who !== 'CEO' && !people.includes(who)) wrong.push(`Doing names ${who}, who is not in PEOPLE.md`)
  if (!line.includes('done when:')) wrong.push(`Doing, no "done when:": "${item}"`)
}
if (/^- \[x\]/im.test(`${section(todo, 'Doing')}\n${section(todo, 'Next')}`)) wrong.push('A finished item stands in Doing or Next: move it to Done')

// The settings
const workers = Number(settings?.match(/^- Workers at the same time: *(\d+)/m)?.[1])
if (!workers) wrong.push('CLAUDE.md has no section "## Company" with a line "- Workers at the same time: 2"')
else if (doing.length > workers) wrong.push(`Doing holds ${doing.length} items, but only ${workers} may work at the same time`)

// The state
const stamp = state.match(/^Updated (\d{4}-\d\d-\d\d) (\d\d:\d\d)/m)
if (!stamp) wrong.push('STATE.md has no line "Updated YYYY-MM-DD HH:MM"')
else if (Date.parse(`${stamp[1]}T${stamp[2]}`) - Date.now() > 120000) wrong.push('The time in STATE.md is in the future: take it from the clock')
for (const name of ['Working now', 'What stands', 'Next step']) if (!section(state, name)) wrong.push(`STATE.md has nothing under "## ${name}"`)

// Git: work that would be forgotten. Only branches called worker/.. belong to the company, others are left alone.
const branches = []
if (git(root, 'rev-parse', '--git-dir') === null) wrong.push('The project is not in Git: a mistake cannot be taken back')
else {
  const open = lines(git(root, 'status', '--porcelain', '--', '.')).length
  if (open) wrong.push(`${open} files are changed and not committed`)
  const lastWork = Number(git(root, 'log', '-1', '--format=%ct', '--', '.', ':(exclude)company', ':(exclude)CLAUDE.md'))
  if (stamp && lastWork - Date.parse(`${stamp[1]}T${stamp[2]}`) / 1000 > 1800) wrong.push('STATE.md is older than the last work: bring it up to date')
  const trees = (git(root, 'worktree', 'list', '--porcelain') ?? '').split('\n\n')
  for (const branch of lines(git(root, 'for-each-ref', '--format=%(refname:short)', 'refs/heads/worker'))) {
    const dir = trees.find((tree) => tree.includes(`\nbranch refs/heads/${branch}`))?.match(/^worktree (.+)$/m)?.[1]
    const loose = dir ? lines(git(dir, 'status', '--porcelain')).length : 0
    const ahead = Number(git(root, 'rev-list', '--count', `HEAD..${branch}`)), behind = Number(git(root, 'rev-list', '--count', `${branch}..HEAD`))
    const named = state.includes(branch)
    if (!ahead && !loose) { branches.push(`- ${branch}: nothing in it that is not merged${named ? ', but STATE.md says somebody works there' : '. It can be removed'}`); continue }
    branches.push(`- ${branch}: ${ahead} commits not merged, ${behind} behind, ${loose} files not committed, last commit ${git(root, 'log', '-1', '--format=%cr', branch)}`)
    if (!named) wrong.push(`${branch} has unfinished work and STATE.md does not name it`)
  }
}

// Only a look: at most 12 lines of each part, at most 260 characters of a line. The files hold the rest.
const show = (title, text) => {
  const all = lines(text)
  if (all.length) console.log(`## ${title}\n${all.slice(0, 12).map((line) => line.length > 260 ? `${line.slice(0, 260)} ...` : line).join('\n')}${all.length > 12 ? `\n(${all.length - 12} more lines)` : ''}\n`)
}
console.log(`# ${root}${stamp ? `, state of ${stamp[1]} ${stamp[2]}` : ''}\n`)
show('Settings', lines(settings).filter((line) => line.startsWith('- ')).join('\n'))
for (const name of ['Working now', 'What stands', 'Not working, not proven', 'Next step']) show(name, section(state, name))
show('Doing', section(todo, 'Doing'))
show('Checking', section(todo, 'Checking'))
show('Next', lines(section(todo, 'Next')).slice(0, 5).join('\n'))
show('Waiting for the owner', section(todo, 'Waiting for the owner'))
show('Branches of workers', branches.join('\n'))
console.log(wrong.length ? `## To repair\n${wrong.map((line) => `- ${line}`).join('\n')}` : 'Nothing has drifted.')
process.exitCode = wrong.length ? 1 : 0
