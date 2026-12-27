// How an agent is called in the agent list and in the resting line.

// Types whose name says nothing beside the task, or has plainer words.
const PLAIN: Record<string, string> = {
  claude: '', 'general-purpose': '', fork: '', teammate: '',
  'web-fetch': 'Web reader', Explore: 'Searcher', Plan: 'Planner',
  'claude-code-guide': 'Claude Code help', 'statusline-setup': 'Status line setup',
}
export const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()
const cap = (s: string) => (s.length <= 3 ? s.toUpperCase() : s.charAt(0).toUpperCase() + s.slice(1))

/** "shop-worker" -> "Shop", "shop-reviewer" -> "Shop check"; a task that opens with a role keeps the project only. */
export function whoOf(type: string, task: string): string {
  if (Object.prototype.hasOwnProperty.call(PLAIN, type)) return PLAIN[type]!
  const m = /^(.+)-(worker|reviewer)$/.exec(type)
  if (!m) return cap(type.replace(/[-_:]+/g, ' '))
  const project = cap(m[1]!.replace(/-/g, ' '))
  return m[2] === 'worker' || /^\p{Lu}[\p{L}\d ._-]{1,24}: /u.test(task) ? project : `${project} check`
}

/** The task in at most `max` characters, cut at a whole word, without (codes). */
export function shortTask(s: string, max = 30): string {
  const t = oneLine(s.replace(/\([^)]*\)/g, ''))
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return (space > 12 ? cut.slice(0, space) : cut).replace(/( (and|of|the|to|for|from|in|on|with|a))+$/i, '').replace(/[ ,:;.-]+$/, '') + '…'
}
