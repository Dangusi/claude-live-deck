# live-deck

**Claude Code goes quiet. This shows what it's doing.**

```
claude plugin install live-deck --marketplace Dangusi/claude-live-deck
```

Paste it in a terminal, press Enter, open Claude. Free.

<picture>
  <source media="(max-width: 600px)" srcset="docs/side-by-side-phone.gif">
  <img src="docs/side-by-side.gif" alt="The same question at the same second, twice. Claude Code alone: an empty screen and a counter. With live-deck: the code appears letter by letter.">
</picture>

## Five parts. Take the ones you like.

### Typing

Claude goes quiet. Is it dead? Now you can watch it type. Only this: `/live-deck only typing`

<img src="docs/typing.gif" width="640" alt="Claude's answer appears letter by letter">

### Bar

One line under your chat, always there. Only this: `/live-deck only bar`

<img src="docs/bar.png" width="640" alt="The status bar and its three important numbers: how full its head is, how much of your weekly limit is used, what this chat cost, roughly">

### Agents

Every helper (agent) Claude sends off, with a price tag. Red = its memory went cold. Only this: `/live-deck only list`

<img src="docs/agents.gif" width="640" alt="Three helpers with their cost. The memory of one counts down from 4 minutes to 0, then its row turns red: cold, waking it costs 1.84 euros">

### Snow

It snows behind your text. No reason. (Fullscreen only.) Only this: `/live-deck only snow`

<img src="docs/snow.gif" width="640" alt="Snow falls behind a chat. Question: why is it snowing in my terminal? Claude: Probably a snow-effect program running.">

### Guard

A helper that has read too much makes every small step expensive. The guard tells it to write down where it is and stop, so that a fresh one can go on. Off until you want it: `/live-deck guard on`

<img src="docs/guard.gif" width="640" alt="A helper grows past 500k tokens and its number turns red. The guard tells it: finish this step, write down where you are, report and stop.">

### All of it

Everything but the guard: `/live-deck full`. Changed your mind: `/live-deck`.

![A real session with everything on: Claude types code, two helpers with their prices, the bar, snow](docs/live-deck.gif)

## Short questions

**Does it touch my settings?** No. Installing adds the plugin; the mod itself only draws. The one exception is the guard, if you switch it on: it talks to your agents.

**Does it send anything anywhere?** No. The numbers stay on your computer.

**I already have a status line.** It asks: keep yours, show both, or use this one.

**How do I get rid of it?** `claude plugin uninstall live-deck`, and Claude Code looks as before.

## Also here: company

Run your project like a small company. You are the owner, Claude is the CEO: it hires workers, checks them and writes everything down.

<img src="docs/company.gif" width="640" alt="Three steps. You type /company and what you want. Two workers with names appear, Mia and Ben. Later you type resume, and Claude knows what each of them finished and what is missing.">

New: `/company:argue`. Fresh Claudes pick holes in your idea, your prompt or your old code. Or they go through what you typed and look for what was forgotten.

Take the mod, this, or both:

```
claude plugin install company --marketplace Dangusi/claude-live-deck
```

[How it works](company-plugin/README.md)

## Long answers

For people who read. All six of you. Click a line, it opens.

<details>
<summary><b>Installing, slowly</b></summary>

<br>

From a terminal: `claude plugin install live-deck --marketplace Dangusi/claude-live-deck`.

Or at the Claude Code prompt:

```
/plugin install live-deck --marketplace Dangusi/claude-live-deck
```

Answer `y` to add the marketplace, pick a scope, then run `/reload-plugins` or start a new session.

The first start asks how much you want to see:

![First start: simple, full, or choose the parts](docs/first-start.gif)

- **Simple:** only the live typing. Came just for that? Press Enter and you are done.
- **Full:** everything but the guard, which stays off until you ask for it.
- **Let me choose:** tick the parts you want.

If you already have a status line, it asks what to do with it: keep yours, show both, or use this one. Your own comes back with `/live-deck bar mine`.

Your settings are never edited. Everything is as before once you uninstall it, also from inside Claude Code: `/plugin uninstall live-deck`.

**Coming from live-typing?** That was this mod's name until 1.5.1. Uninstall it, then install live-deck; `/live-typing` still works as a command.

</details>

<details>
<summary><b>Typing: what you see and how to slow it down</b></summary>

<br>

What Claude writes appears letter by letter, right where it will stay, so the text never jumps when it is done: the reply, its thinking, the code it writes and the commands it runs, with the last lines of their output.

- `/live-deck demo` types the next reply slowly enough to follow, then goes back to normal.
- `/live-deck agents full` also shows what a helper agent is typing while Claude waits for it; `brief` only says when one starts and finishes.
- `/live-deck off` and `/live-deck on` switch it.
- It also works in the desktop app. The bar, the agent list and the snow are for the terminal.
- In very long fullscreen chats (over 500 replies) the typing moves to the band above the prompt.

</details>

<details>
<summary><b>Bar: every sign on it, explained</b></summary>

<br>

Model, context, cache, limits, weekly resets, cost and total on one line.

![The status bar, explained](docs/status-bar.png)

- **Pace mark `│`:** how much of the window has gone by. If the green runs past it, you are using your limit faster than it refills.
- **Weekly resets `✓○○○`:** tell it when you bought your plan, `/live-deck plan 2026-01-15`. Bought on a reset day? Add the time: `/live-deck plan 2026-01-15 16:50`.
- **`Σ` total:** every session on this computer since you installed the mod, counted on this computer only. Add what you spent before with `/live-deck spent 250`.
- **Several computers?** If you add them up yourself, write `{ "usd": 1234.5 }` to `~/.claude/live-deck-total.json` and the bar shows that instead.
- **Limits** only show on plans that report them. In a narrow window the least important parts leave first.
- **Prices are estimates** at API list prices. On a subscription they show how fast your limit goes, not what you pay. Euros use a fixed, rough rate.

</details>

<details>
<summary><b>Agents: the list, explained</b></summary>

<br>

Every agent with its task, context, cost and cache. Red = expensive to wake.

![The agent list, explained](docs/agent-list.png)

Under the status bar, one dim line for the agents that are finished:

```
✓ resting: Rita 189k 45m · Login fix 58k 12m · +2
```

Name, context, and the minutes its memory still lasts. Until then a follow-up question is cheap. When the time is up it leaves the line, and there is nothing you have to do. The name is what stands before the colon in the agent's task ("Rita: write the tests"). Too narrow a window, no line.

**Running jobs:** if a tool of yours measures them, it can write `~/.claude/live-deck-jobs.json`. Then each job shows in the row of the agent that started it (`render ▌ 1.3 cores`, with a small load bar), and a line under the bar shows the whole computer. The mod itself measures nothing. The format stands at the top of [`hooks/measured.ts`](hooks/measured.ts).

**`waiting for its job 21m`:** the agent is done, but a background command it started still runs. Claude Code keeps it in the list until that ends.

</details>

<details>
<summary><b>Guard: what it says to your agents</b></summary>

<br>

An agent sends its whole context again at every step, so a big one makes every small step expensive. The guard steps in at four moments. The main conversation never gets a limit:

- **At the limit** (500k tokens unless you choose another): the agent is told to finish its step, write down where it is, report and stop. One that began changing files late gets more room, at most 1.6 times the limit. If its model holds less, it is told when 80 % of that is full. It is told, not cut off; while the guard is on, one sentence in its task says that such a message is real. From half the limit on, one that only reads and changes nothing is told to read less.
- **Waking a cold one over 200k:** the message is not sent. Claude gets the reason and the price, and can send it again with `WAKE ANYWAY:` and why.
- **New work for one over 350k:** it goes through, with a hint that a big job is cheaper in a fresh agent.
- **A forgotten background job:** an agent that is finished, but whose job still runs after 10 minutes, is mentioned once to whoever started it.

`/live-deck guard on` starts it, `/live-deck guard 300k` sets another limit (100k at least), `/live-deck guard off` stops it.

</details>

<details>
<summary><b>Why red costs money</b></summary>

<br>

An agent sends its whole context to the model again at **every step**. Claude keeps a ready copy of it, the prompt cache, so that this is cheap. But the copy runs out: after 5 minutes by default for agents, or after 1 hour. The next step then pays for the whole context again.

[Prices](https://platform.claude.com/docs/en/about-claude/pricing) compared with reading the text fresh once (Opus 5.5 and 5.6):

| | Price |
|---|---|
| Read fresh | 1x |
| Save a 5-minute copy | 1.25x |
| Save a 1-hour copy | 2x |
| Read from the copy | **0.05x** |

So for an agent with 400k tokens of context that waits 20 minutes for a slow test:

| | What its next step costs |
|---|---|
| 5-minute copy: gone, saved again | 400k x 1.25 = **500k** |
| 1-hour copy: still there | 400k x 0.05 = **20k** |

To give your agents the 1-hour copy, put this into `~/.claude/settings.json` (the mod does not do it for you):

```json
{ "subagentPromptCacheTtl": "1h" }
```

</details>

<details>
<summary><b>Wake it or start a fresh one? What I measured</b></summary>

<br>

From 406 of my own agents in 12 sessions, replayed at list prices:

- **31 %** of what the agents cost was context paid for a second time after a wait.
- With the 1-hour copy they would have been about **20 % cheaper**. Not always: an agent that never waits gets more expensive, and one of the sessions would have too.
- A fresh agent used about **409k** tokens' worth before its first change (median of 185). Waking a cold one costs about 2x its context with a 1-hour copy. So the break-even is near **200k**:

| Cold agent's context | Waking it | Better |
|---|---|---|
| 100k | 200k | wake it |
| 200k | 400k | a tie |
| 400k | 800k | start a fresh one from its notes |
| 600k | 1,200k | start a fresh one from its notes |

Your numbers will differ.

</details>

<details>
<summary><b>Snow: a serious look</b></summary>

<br>

It falls behind the interface and only shows where the screen is empty, so it never covers a word.

![Snow in an empty chat](docs/snow-empty.gif)

It needs the fullscreen layout (`"tui": "fullscreen"`). Claude Code has some snow of its own in winter; `/snow` turns that off.

</details>

<details>
<summary><b>All commands</b></summary>

<br>

`/live-deck` opens the settings: arrows to move, Enter to choose, Esc to close. Or directly:

```
/live-deck simple | full                       only the typing, or everything but the guard
/live-deck only typing | list | bar | snow     just these parts (one or more; guard works too)
/live-deck on | off | demo                     live typing (demo: one slow reply)
/live-deck agents full | brief | off           agents' live typing in the main view
/live-deck list on | off | usd | eur           the agent list, and the currency
/live-deck bar mine | both | replace | off     the status bar beside your own
/live-deck guard on | off | 500k               tells agents to stop before they get expensive
/live-deck snow on | off
/live-deck plan 2026-01-15 [16:50]             when you bought your plan, for the weekly resets
/live-deck spent 250                           dollars spent before this mod, added to the total
```

Parts can be mixed: `/live-deck only typing snow`. Each works alone, and what you switch off does not show. Everything is remembered for new sessions.

</details>

<details>
<summary><b>What is real in the pictures</b></summary>

<br>

Recorded in real sessions, at real speed: side by side, typing, snow, everything together, company, the first start, and the bar with its three numbers. What was done to them:

- Some show only a part of the window. Where the snow is not the point, it was taken out.
- Side by side is two sessions with the same question, lined up at the same second.
- Company is two sessions, put together from their rows, with the waiting cut out. "Next week" was the same evening.

Not recorded: the helpers in the agent and guard pictures, and everything in the two explained pictures in the long answers, are made up. In the moving ones the rows and the guard's words come from the mod's own code, and a minute passes in half a second.

</details>

[Bugs and ideas](https://github.com/Dangusi/claude-live-deck/issues) · MIT License
