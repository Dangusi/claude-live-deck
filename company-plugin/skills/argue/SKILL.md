---
name: argue
description: Claude argues with itself before something is built or kept. Fresh agents with opposite jobs attack an idea, a plan, a prompt, a brief or old code, or check a to-do list and a result against what the user really typed. Use it when the user says "argue with yourself", "argue about this", "make this prompt better", "is this idea any good", "did you catch everything I said", "what of the old code can go". Not for a button, a small repair or a question with a plain answer.
argument-hint: "[words | idea | prompt | code] [what it is about]"
allowed-tools: Bash(node "${CLAUDE_SKILL_DIR}/words.mjs" *)
---

# Argue

Where this comes from it is called *ginčas*, Lithuanian for argument.

You had the idea, so you are the worst person to judge it. An argument lets fresh agents with opposite jobs go at it, and only what can be shown counts. The result is a decision, not a discussion.

## First: how big

| Size | Who | For |
|---|---|---|
| **small** (the default) | one fresh attacker, you answer | a prompt, a brief, an idea, one file |
| **full** | two opposites, apart from each other, and you decide | a long wish list, a plan for days, a big old part, a story, anything hard to undo |
| **none** | nobody | a button, a text, a repair, a thing that is tried out faster than argued about |

Say in one line which size you take. In a company its agents count as workers. A third agent who only asks questions is worth it only when the two agree too quickly on something expensive.

## Second: which one

**words: did we catch what the user said?**
Source is what the user TYPED, never a summary, a board or your memory of it: `node "${CLAUDE_SKILL_DIR}/words.mjs" ${CLAUDE_SESSION_ID} [--since 2026-12-27T14:00] [--context]` prints it with numbers, also from before a compact, and what was picked in choice boxes. `--context` puts the end of Claude's message before each one: "yes" alone means nothing. Another chat: its id or its file. Pictures are not in it: what hangs on one is unclear, not guessed. People dictate and type fast: read for the meaning, invent nothing.
- *The lawyer of the user* first lists the wishes with the numbers of the messages, only then judges each: **there** (in the thing itself, seen; in a plan or a script alone is not there) · **open** (which line of the list) · **weakened** (something they said got smaller, safer or turned round: quote their words beside ours) · **missing** · **overtaken** (by which later word of theirs) · **unproven** (needs an ear, a hand, the user). One page: the worst ten, each with the smallest repair. The table of all wishes goes behind it.
- *The prosecutor of the list* (full only): what on our list did nobody ask for, what is double, dead, dull, in the wrong order?

**idea: is this the right thing?** (plans, features, stories too)
- *One* makes the strongest version of it, from the person who will use it.
- *The other* makes the plainest version that gives most of it for a tenth of the work, or shows that the goal needs something else.

**prompt: does it make Claude do the right thing?** (briefs, skills, rules, CLAUDE.md too)
- Do not argue about wording, RUN it. Write down first what a good answer has and which mistake must not happen. Take three real inputs, one of them nasty.
- *The attacker* gets the prompt without your explanations: where can it be read two ways, what does it forbid by accident, which sentence changes nothing? It writes a rival version.
- Both versions run on the same inputs with fresh agents. Somebody who does not know which is which compares. As good and shorter wins.

**code: what of the old may stay, may the new go out?**
- *The accuser* names what is wrong, dead, double or slow, and what the text promises but the code does not keep. Each with a proof: a failing test, a run, a measured number, a search that finds no caller. Sorted: blocks / soon / small. With each: seen in real use or only in a test, and how often can it happen? At the end what was attacked in vain, so that you know what is covered.
- *The defender* of old code finds out why each odd line is there (git history, tests, notes, the bug it once repaired) and what breaks without it. New code is defended by whoever built it, point by point, and only then repaired.
- Not proven either way? Old code stays as it is. New code waits. Nobody changes the thing itself during the argument, tests go into a copy.

## The rules

1. **Apart first.** Nobody sees the other's work, or your opinion, before the own one is finished. Otherwise they only nod.
2. **Then the attack.** Each gets the other's paper and has to bring it down. Agents that are still there get it by SendMessage; that is cheaper than new ones.
3. **Proof beats opinion.** The words of the user, a run, a test, a number, a source with its place. "I would prefer" does not count.
4. **You answer every point,** also in the small size: accepted (what changes), refused (with the proof), or asked back once. Silence is not an answer.
5. **Giving in is allowed and written down.** Stealing the other's good part too. Nobody has to disagree: if they agree with proofs, it is over.
6. **Two rounds at most.** Not better after the second? Then the plain version wins.
7. **You check before you decide.** Look up the three heaviest claims yourself. Agents are sometimes sure and wrong.
8. **You decide.** Taste, money and anything public stay with the user.

Every brief says: the question in one sentence, the job (one side only), where the source is, what counts as proof, one page (tables behind it), change nothing but your own paper and your own copy, stop your own background jobs.

## What comes out

At most one page, where the project keeps its decisions (in a company `company/DECISIONS.md`): what stands · what fell and why · what nobody had seen before · what happens now. Missing and weakened wishes go on the to-do list in the words of the user.

To the user: three to five short lines. What changed because of it, the most surprising find, at most one question. Never the argument itself. Nothing found? Say that; it is a result.
