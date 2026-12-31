// Makes a fat company/TODO.md small again. Nothing is lost: the full texts move into files of their own, word for word.
//   node slim.mjs [project folder]            only shows what would happen
//   node slim.mjs [project folder] --write    does it
// An item over 600 bytes -> company/items/<number>.md and one line on the board. Later -> company/LATER.md. Done beyond the last ten -> company/DONE.md.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const args = process.argv.slice(2), write = args.includes('--write')
const root = resolve(args.find((arg) => !arg.startsWith('--')) || '.')
const at = (file) => join(root, file)
const read = (file) => readFileSync(at(file), 'utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n')
const BOARD = 'company/TODO.md', LONG = 600, KEEP = 10
if (!existsSync(at(BOARD))) { console.log(`There is no ${BOARD} in ${root}`); process.exit(1) }

const text = read(BOARD), files = {}
const used = new Set(existsSync(at('company/items')) ? readdirSync(at('company/items')) : [])
const bytes = (value) => Buffer.byteLength(value), kb = (value) => (bytes(value) / 1024).toFixed(1)
const add = (file, title, body) => { files[file] = `${files[file] ?? (existsSync(at(file)) ? read(file).trimEnd() : `# ${title}`)}\n\n${body.trim()}` }

function shorten(value, length) {
  const flat = value.replace(/\s+/g, ' ').trim()
  if (flat.length <= length) return flat
  const part = flat.slice(0, length), end = Math.max(part.lastIndexOf('. '), part.lastIndexOf(' · '), part.lastIndexOf('; '))
  return `${(end > length / 2 ? part.slice(0, end + 1) : part.slice(0, Math.max(part.lastIndexOf(' '), 1))).trim()} ...`
}

function oneLine(item) {
  if (bytes(item) <= LONG) return item
  const body = item.slice(6), find = (pattern) => body.match(pattern)?.[1].replace(/\s+/g, ' ').trim()
  const base = body.match(/^\**(\d+[a-z]?)\b/)?.[1] ?? (body.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').split('-').filter(Boolean).slice(0, 5).join('-').slice(0, 40) || 'item')
  let name = `${base}.md`
  for (let n = 2; used.has(name); n++) name = `${base}-${n}.md`
  used.add(name)
  files[`company/items/${name}`] = item.trimEnd()
  const done = find(/done when: ?([^\n]*?)(?= · |\n|$)/), who = find(/who: ?([^·\n]+)/)
  return `${item.slice(0, 6)}${shorten(body.split(/ · done when:/)[0].replaceAll('**', ''), 240)}${done ? ` · done when: ${shorten(done, 140)}` : ''}${who ? ` · who: ${shorten(who, 50)}` : ''} · detail: company/items/${name}\n`
}

const board = text.split(/^(?=## )/m).map((part) => {
  const head = part.match(/^## [^\n]*\n/)?.[0]
  if (!head) return part
  const body = part.slice(head.length)
  if (/^## Later\s/.test(head)) {
    if (body.trim() && !body.includes('company/LATER.md')) add('company/LATER.md', 'Later: ideas and things that rest', body)
    return `${head}See \`company/LATER.md\`.\n\n`
  }
  const items = body.split(/^(?=- \[[ xX]\] )/m), before = /^- \[/.test(items[0]) ? '' : items.shift() ?? ''
  if (/^## Done\s/.test(head) && items.length > KEEP) add('company/DONE.md', 'Done, newest first', items.splice(KEEP).join(''))
  return `${head}${before}${items.map(oneLine).join('')}\n`
}).join('').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'

const names = Object.keys(files)
console.log(`${BOARD}: ${kb(text)} KB -> ${kb(board)} KB (limit 25). Files written beside it: ${names.length ? names.slice(0, 8).join(', ') + (names.length > 8 ? ` and ${names.length - 8} more` : '') : 'none'}`)
if (!names.length) console.log('Nothing to move.')
else if (!write) console.log('Nothing is changed yet. With --write it is done.')
else {
  for (const [file, body] of Object.entries(files)) { mkdirSync(dirname(at(file)), { recursive: true }); writeFileSync(at(file), `${body}\n`) }
  writeFileSync(at(BOARD), board)
  console.log('Done. Look at the changes before you commit. Still over the limit? Then too much is called "next": move what is not near to LATER.md.')
}
