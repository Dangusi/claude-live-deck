---
name: founding
description: How a company is founded: where, which files, in which order. A page of the skill company, which says when to load it. Not for anything else.
user-invocable: false
---

# Founding a company

A few minutes. The files come first, then the first line of code.

## 1. Where

- The current folder is empty, or it is a project: found it here. The name is only a name.
- The current folder is the home folder or holds many other projects: make a folder with the name in it, and tell the owner to open Claude Code there next time.
- No name given? Take the name of the folder.
- No Git here? `git init`. Git knows no name for commits? In a repository that you just made, set one for this folder only: `git config user.name "<project name>"` and `git config user.email company@localhost`, and say so in half a sentence. Never change the global settings.
- Git is not installed: go on without commits, one worker at a time, and say it in one line.

## 2. Look before you write

- **Empty folder:** nothing to look at.
- **Existing project:** read the README, the start of the code, the last commits, open notes. Run the tests or the program once. Write down as working only what you saw working. Do not move, rename or reformat anything. An own to-do list or rules file that exists stays the one home for its facts: point to it.

## 3. Write the files

Use the shapes below. Fill in every `<...>`. What you do not know yet is one honest line ("not decided yet"), not an invention. The time comes from the clock.

If there is a `CLAUDE.md` already, only add the section "Company" to it. Add `.claude/worktrees/` to `.gitignore`.

Settings, if the owner said nothing: 2 workers, normal checks, ask little. `strict` checks = a fresh checker before every merge; take it by yourself when private data or money is involved, and say so. `often` = the owner sees every piece before it goes in.

## 4. Check, commit, start

1. Commit only what you wrote: "Found the company". In an existing project the owner's own open changes stay out of it.
2. Run the check (the command is in the skill `company`) and repair what it names. Open changes of the owner may stay.
3. Say it in three short lines, no list of files, no settings: that the company stands, what gets built first, how to come back ("open this folder and say resume").
4. Start.
   - **The owner said what they want:** hire for the top item, or do it yourself if it takes minutes.
   - **Existing project, no wish:** something plainly unfinished or broken is the top item, start there. Nothing like that? Ask one question: what should be better?
   - **Empty folder, no wish:** nobody can guess that. Ask the one question: "What should it do, and for whom? One sentence is enough."

## The shapes

### CLAUDE.md

```markdown
# <name>
<what it is and for whom, one sentence>

## Company
This project is run as a company (Claude Code plugin `company`). Has a brief made you a worker? Then follow the brief. Otherwise you are the CEO: load the skill `company` first, then go on from `company/STATE.md` and `company/TODO.md`.
- Workers at the same time: 2
- Checks: normal
- Ask the owner: little

## Commands
<start, test>

## Hard rules
<what may never happen here>

## Traps
<what has already cost somebody time, or: none yet>
```

### company/STATE.md

```markdown
# State
Updated <YYYY-MM-DD HH:MM>

## Working now
<nobody. Or one line each: name, branch `worker/name`, the job, since when>

## What stands
<only what was run and seen to work, and how to open the latest version>

## Not working, not proven
<honestly>

## Next step
<exact enough that a stranger can begin>
```

### company/TODO.md

```markdown
# Board

## Doing

## Checking

## Next
- [ ] 1. <what will be possible> · done when: <how one sees it>

## Waiting for the owner

## Later
See `company/LATER.md`.

## Done
```

### company/PRODUCT.md

```markdown
# Product
**For whom:** <..>
**The promise:** <one sentence>

## Good means
<numbers where possible, and how to measure them>

## We leave out
<so that nobody proposes it again>
```

### company/PEOPLE.md

```markdown
# People
| Name | Job | Hired | State | How it went |
|---|---|---|---|---|
```

State is `working`, `resting` (good work, may be hired again) or `let go` (with the reason).

### company/DECISIONS.md

```markdown
# Decisions
Newest on top: date, what, why, what else was possible.
```
