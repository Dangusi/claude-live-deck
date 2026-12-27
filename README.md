# live-deck

**See what Claude Code is doing, what it costs, and which agent you should not wake up.**

A mod for the Claude Code terminal: live typing, a status bar, an agent list with cost and cache timers, and snow.

![live-deck: live typing, status bar, agent list and snow](docs/live-deck.gif)

## Take only what you want

Four parts, one install. Each works alone, and what you switch off does not show.

| Part | What it does | Only this one |
|---|---|---|
| **[Live typing](#live-typing)** | Replies, thinking, code and commands type out while they are being written | `/live-deck only typing` |
| **[Status bar](#status-bar)** | Model, context, cache, limits, weekly resets, cost and total on one line | `/live-deck only bar` |
| **[Agent list](#agent-list)** | Every agent with its task, context, cost and cache. Red = expensive to wake | `/live-deck only list` |
| **[Snow](#snow)** | Falls behind the text, never on it | `/live-deck only snow` |

Mix them as you like: `/live-deck only typing snow`. Everything: `/live-deck full`. Change your mind any time.

## Install

At the Claude Code prompt:

```
/plugin install live-deck --marketplace Dangusi/claude-live-deck
```

Answer `y` to add the marketplace, pick a scope, then run `/reload-plugins` or start a new session. From a shell: `claude plugin install live-deck --marketplace Dangusi/claude-live-deck`.

The first start asks how much you want to see:

![First start: simple or full](docs/first-start.gif)

- **Simple:** only the live typing. Came just for that? Press Enter and you are done.
- **Full:** everything.
- **Let me choose:** tick the parts you want.

If you already have a status line, it asks what to do with it: keep yours, show both, or use this one.

> **Your settings are never edited.** The mod only draws. Your own status line comes back with `/live-deck bar mine`, and everything is as before once you uninstall it: `/plugin uninstall live-deck`.

## Live typing

What Claude writes appears letter by letter, right where it will stay, so the text never jumps when it is done: the reply, its thinking, the code it writes and the commands it runs, with the last lines of their output.

- `/live-deck demo` types the next reply slowly enough to follow, then goes back to normal.
- `/live-deck agents full` also shows what a helper agent is typing while Claude waits for it; `brief` only says when one starts and finishes.
- `/live-deck off` and `/live-deck on` switch it.

## Status bar

![The status bar, explained](docs/status-bar.png)

- **Pace mark `│`:** how much of the window has gone by. If the green runs past it, you are using your limit faster than it refills.
- **Weekly resets `✓○○○`:** tell it when you bought your plan, `/live-deck plan 2026-01-15`. Bought on a reset day? Add the time: `/live-deck plan 2026-01-15 16:50`.
- **`Σ` total:** every session on this computer since you installed the mod, counted on this computer only. Add what you spent before with `/live-deck spent 250`.
- Limits only show on plans that report them. In a narrow window the least important parts leave first.

## Agent list

![The agent list, explained](docs/agent-list.png)

### Why "cold" matters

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

### What I measured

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

Your numbers will differ. To give your agents the 1-hour copy, put this into `~/.claude/settings.json` (the mod does not do it for you):

```json
{ "subagentPromptCacheTtl": "1h" }
```

## Snow

It falls behind the interface and only shows where the screen is empty, so it never covers a word.

| Empty chat | Full chat |
|---|---|
| ![Snow in an empty chat](docs/snow-empty.gif) | ![Snow behind a full chat](docs/snow-full.gif) |

It needs the fullscreen layout (`"tui": "fullscreen"`). Claude Code has some snow of its own in winter; `/snow` turns that off.

## Commands

`/live-deck` opens the settings: arrows to move, Enter to choose, Esc to close. Or directly:

```
/live-deck simple | full                       only the typing, or everything
/live-deck only typing | list | bar | snow     just these parts (one or more)
/live-deck on | off | demo                     live typing (demo: one slow reply)
/live-deck agents full | brief | off           agents' live typing in the main view
/live-deck list on | off | usd | eur           the agent list, and the currency
/live-deck bar mine | both | replace | off     the status bar beside your own
/live-deck snow on | off
/live-deck plan 2026-01-15 [16:50]             when you bought your plan, for the weekly resets
/live-deck spent 250                           dollars spent before this mod, added to the total
```

Everything is remembered for new sessions.

## Good to know

- **Prices are estimates** at API list prices. On a subscription they show how fast your limit goes, not what you pay. Euros use a fixed, rough rate.
- **Private:** the mod sends nothing anywhere. Its numbers come from Claude Code and stay on your computer.
- **Own total:** if you add up several computers yourself, write `{ "usd": 1234.5 }` to `~/.claude/live-deck-total.json` and the bar shows that instead.
- The status bar, the agent list and the snow are for the terminal. The live typing also works in the desktop app.
- In very long fullscreen chats (over 500 replies) the typing moves to the band above the prompt.
- **Coming from live-typing?** That was this mod's name until 1.5.1. Uninstall it, then install live-deck; `/live-typing` still works as a command.

The two explained pictures are drawn with made-up projects; the others are recorded in a real session.

## Also here: company

Run your project like a small company. You are the owner, Claude is the CEO: it hires workers, checks them and writes everything down. Next week you say `resume` and it goes on. Take the mod, this, or both:

```
claude plugin install company --marketplace Dangusi/claude-live-deck
```

[How it works](company-plugin/README.md)

## Bugs and ideas

[Open an issue](https://github.com/Dangusi/claude-live-deck/issues).

## License

MIT
