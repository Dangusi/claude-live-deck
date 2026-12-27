---
name: hiring
description: How a worker is hired, briefed, judged and let go. A page of the skill company, which says when to load it. Not for anything else.
user-invocable: false
---

# Hiring

A worker is a subagent (the Agent tool). It knows nothing except its brief and the project's files.

## Before you hire

1. The item is on the board, under Doing, with the worker's name.
2. Pick a short name nobody has yet: look into `company/team/` and PEOPLE. A name used twice overwrites an old note.
3. Give it a branch and a folder of its own, from the project folder: `git worktree add .claude/worktrees/<name> -b worker/<name>`. Do it by hand like this. The automatic worktree of the Agent tool may start from the version on the server and miss your latest commits.
4. A row in PEOPLE and a line in STATE. Commit, so that the worker's branch has them. (Or make the branch after the commit.)

Without Git, or for a job that only reads, skip step 3.

## The brief

The description of the Agent call starts with the name, then the job in plain words: "Mia: undo". That line is what the owner sees.

```text
You are Mia, a worker of the company <project>. Not the CEO: do not hire anybody and do not load the skill company.
Your folder: <full path of the worktree>. Work only there. Your branch: worker/mia.

GOAL: <what will be possible afterwards, for whom, and why it matters>
EXISTS: <files with line numbers, commands, what was tried before>
TRAPS: <what looks right and is not>
HARD RULES: <what may never happen>
DONE WHEN: <how one sees it, and the command that proves it>
OTHERS: <who owns what; whom to ask about which number; or: nobody else>

How you build it is yours. If something in this brief is clumsy, do it better and say so.
Commit after every step that works. Keep company/team/mia.md short and current: what stands, traps, the next step.
Leave no server running. Do not merge, push or publish.
REPORT, short: what works and how you proved it, how to try it, the three weakest things.
```

- **Skill comes from substance:** named techniques, real examples, a way to measure. "You are a world-class expert" adds nothing.
- **Model:** the strongest one where judgement decides the result (design, safety, hard bugs). A cheaper one for mechanical work.
- **Creative and big:** the brief asks for a study of real examples and one small sample first. The rest is a second order, after the owner has seen the sample.

## While they work

- Let them run in the background, so that the owner can talk to you.
- New wishes go on the board. Interrupt only if the running work would come out wrong otherwise.
- **Two whose work touches:** tell each one the id of the other (SendMessage), what the other does, and who decides what. They settle the shared numbers before either builds, and write them into their notes. No agreement after two messages? You decide.
- "It is running" is not an answer. Look at the last commit after ten minutes, then now and then. What will not be ready is cut smaller.

## When they report

1. Bring the current main branch into theirs, run the tests, use the thing yourself. Your own shell stays in the project folder (`git -C <their folder>`), otherwise their folder cannot be removed afterwards.
2. Something wrong: one message with exact corrections. The same thing wrong again: end it, one line in PEOPLE why, and a fresh worker whose brief starts from that reason.
3. Good: through the gate, merge, then `git worktree remove .claude/worktrees/<name>` and `git branch -d worker/<name>`. The note stays in `company/team/`.

## Waking an old one

- It has to send its whole memory again. After a longer pause that memory is no longer cached and is charged like new. So a big one that has rested is not woken. A fresh one starts from the note.
- Above about 350k tokens of context, or more than half of its window: small repairs at most. The size stands in its last report from the Agent tool.
- Somebody was cut off in the middle? A fresh one starts from the branch and the note. That is why both are kept current.

## The fresh checker

A new subagent each time. It gets the thing, what it must do and what may never happen. It does not get the builder's report or your opinion. Its job is to break it, and to show how. It repairs nothing. Afterwards only the repairs are checked once more.
