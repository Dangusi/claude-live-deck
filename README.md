# live-deck

A Claude Code mod that shows what Claude and its agents are doing, live, in the terminal:

- **Live typing:** the reply, the thinking, the code and the commands type out letter by letter above the prompt as they stream.
- **Agent list:** every working agent's row shows its model and effort, its context, what it cost so far and how long its prompt cache still lasts. An agent whose cache ran out turns red and says what waking it costs.
- **Snow,** behind the text. Because why not.

```
Shop · Fix the checkout                      Opus 5.6 high · ctx 327k · $7.96
Shop · Write the import                      Opus 5.6 high · ctx 616k · $18.34 · waiting · cache 12m
Shop check · Read the diff                   Opus 5.6 high · ctx 402k · $6.10 · waiting · cold · wake $3.22
```

![demo](docs/demo.gif)

## Install

At the Claude Code prompt:

```
/plugin install live-deck --marketplace Dangusi/claude-live-deck
```

Answer `y` to add the marketplace, then pick a scope. Or from a shell:

```
claude plugin install live-deck --marketplace Dangusi/claude-live-deck
```

Then run `/reload-plugins` or start a new session. Everything is on from the start.

Until version 1.5.1 this mod was called **live-typing**. To move over: `/plugin uninstall live-typing`, then install as above. The command `/live-typing` still works; settings start fresh.

## Use

`/live-deck` opens a small picker: arrows to move, Enter to choose, Esc to close.

- Typing: On, Demo (the next reply only, slow enough to follow, then back), Off.
- Snow: On, Off. In the terminal's fullscreen layout (`"tui": "fullscreen"`), snow falls over the whole window, behind the text and never on it. It is on from the start.
- Agent list: On, Off (Claude Code's own rows).
- Agents in the main view: Full (a helper agent's live typing under its name, while Claude is idle or waiting on it), Brief (just its name and what it is doing, when it starts and finishes), Off.

The same without the picker:

```
/live-deck on | off | demo
/live-deck agents full | brief | off
/live-deck list on | off
/live-deck list usd | eur
/live-deck snow on | off
```

On/Off, the agent list, its currency, the snow and the agents setting are remembered for new sessions; Demo is not. Agents start as Off, the snow as On. A helper agent's own view (opened from the tasks list) always shows its typing.

A reply types where it will stay. In the fullscreen layout (`"tui": "fullscreen"`) it types right in the transcript, under your prompt in a short chat and at the bottom in a long one, so the text never jumps when it is done; if you have scrolled up, the band above the prompt shows it meanwhile. On the classic screen the band types it and the transcript takes over from where the band left off. Code, commands and tools always type in the band.

Known limit: Claude Code gives a mod at most 500 transcript rows per conversation. In a very long fullscreen conversation, replies after that type in the band above the prompt instead.

### Reading the agent list

- **ctx** is what the agent carries along at every step. Yellow from 300k, red from 500k.
- **cache 12m**: Claude keeps an agent's context ready for 5 minutes or 1 hour after each request. Shown while an agent waits, yellow for the last 10 minutes.
- **cold · wake $3.22**: the cache ran out, so the next step writes the whole context again, at about this price. For a large agent, a fresh one is often cheaper.
- Prices are estimates at API list prices; on a subscription they show how fast your limit goes, not what you pay. Euros use a fixed, rough rate.
- Workers keep their cache for 5 minutes by default. If yours often wait on long commands, `"subagentPromptCacheTtl": "1h"` in `settings.json` can be cheaper.
- The list draws in the terminal only.

## Bugs and ideas

Open an issue: https://github.com/Dangusi/claude-live-deck/issues

## License

MIT
