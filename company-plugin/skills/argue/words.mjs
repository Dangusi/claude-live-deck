#!/usr/bin/env node
// Prints what the user really typed or chose in a Claude Code chat, numbered, also from before a compact.
// node words.mjs <session id | file.jsonl> [--since 2026-12-27T14:00] [--context]
//   --since    times are this computer's own time, like the ones printed
//   --context  before each message the end of what Claude had said ("yes" alone means nothing)
// Reads only, sends nothing.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const args = process.argv.slice(2)
const pull = (name, takes) => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, takes)[takes - 1] }
const context = !!pull('--context', 1)
const sinceText = pull('--since', 2)
const at = t => new Date(/^\d{4}-\d\d-\d\d$/.test(t) ? t + 'T00:00' : t.replace(' ', 'T')).getTime()
const since = sinceText ? at(sinceText) : 0
const want = args[0]
if (!want || Number.isNaN(since) || args.length > 1) {
  console.error('usage: words.mjs <session id | file.jsonl> [--since 2026-12-27T14:00] [--context]'); process.exit(2)
}

let file = want
if (!want.endsWith('.jsonl')) {
  const root = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects')
  const dirs = fs.existsSync(root) ? fs.readdirSync(root) : []
  file = dirs.map(d => path.join(root, d, want + '.jsonl')).find(f => fs.existsSync(f))
}
if (!file || !fs.existsSync(file)) { console.error('no chat found: ' + want); process.exit(1) }

const two = n => String(n).padStart(2, '0')
const local = ms => { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}` }
const plain = c => typeof c === 'string' ? c
  : Array.isArray(c) ? c.filter(x => x?.type === 'text').map(x => x.text).join('\n') : ''
const clean = t => t.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
  .replace(/<pasted_content[^>]*>/g, '(pasted, not typed: ').replace(/<\/pasted_content[^>]*>/g, ')').trim()
// Stands in the user's place, but no person typed it.
const notTyped = t => !t || /^(<(command-|local-command|task-notification|bash-|cross-session|agent-message)|\[SYSTEM NOTIFICATION|\[Request interrupted|Base directory for this skill|This session is being continued|Caveat:)/.test(t)
// The answers to a question with choices (AskUserQuestion) are stored as a tool result.
const chosen = r => r && typeof r === 'object' && Array.isArray(r.questions) && r.answers && typeof r.answers === 'object'
  ? Object.entries(r.answers).map(([q, a]) => `(chosen) ${q}\n-> ${a}${r.annotations?.[q]?.notes ? ' · ' + r.annotations[q].notes : ''}`).join('\n') : ''

const last = new Map()
let n = 0, shown = 0, said = ''
for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
  if (!line.trim()) continue
  let d; try { d = JSON.parse(line) } catch { continue }
  if (d.isSidechain || d.isMeta || d.isCompactSummary) continue
  if (d.type === 'assistant') { said = plain(d.message?.content).trim() || said; continue }
  const from = (d.origin || d.attachment?.origin)?.kind
  if (from && from !== 'human') continue // another session or a background job
  let t = ''
  if (d.type === 'user') t = chosen(d.toolUseResult) || plain(d.message?.content)
  else if (d.type === 'attachment' && d.attachment?.type === 'queued_command' && d.attachment.commandMode !== 'task-notification') t = plain(d.attachment.prompt)
  t = clean(t)
  if (notTyped(t)) continue
  const ms = new Date(d.timestamp).getTime()
  // The same message can be stored twice within a moment. A second "yes" later is a second yes.
  if (Math.abs(ms - (last.get(t) ?? -Infinity)) < 60_000) continue
  last.set(t, ms)
  n++
  if (ms < since) continue
  shown++
  if (context && said) console.log(`    Claude before: ...${said.replace(/\s+/g, ' ').slice(-400)}`)
  console.log(`[${n}] ${local(ms)}\n${t}\n`)
}
if (!shown) { console.error('nothing typed by the user was found' + (since ? ' since then' : '')); process.exit(1) }
