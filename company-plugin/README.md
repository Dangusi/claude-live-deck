# company

Your project, run like a small company. **You are the owner. Claude is the CEO.** It hires workers (subagents), checks what they bring, and writes everything down.

You close the chat. Next week you open a new one and say `resume`. It knows what stands and goes on.

<img src="../docs/company.gif" width="640" alt="Three steps. You type /company and what you want. Two workers with names appear, Mia and Ben. Later you type resume, and Claude knows what each of them finished and what is missing.">

## Start

```
claude plugin install company --marketplace Dangusi/claude-live-deck
```

Paste that in a terminal. Then open Claude in an empty folder, or in a project you already have, and type:

```
/company plant-diary a page that tells me which plant is thirsty
```

That is all. No form to fill in. (The plants have one, but it is short.)

## What you say

| You say | What happens |
|---|---|
| `/company name what you want` | founds the company and starts |
| `resume` | goes on where it stopped |
| `what is left?` | reads you the board |
| `only one worker` | one worker it is |
| `I don't like the green` | changes the green, and only the green |

## It argues with itself

You type fast and want twelve things. Claude writes a neat list of ten. Nobody notices.

```
/company:argue did you catch everything I said?
```

A fresh agent becomes your lawyer. It reads what you really typed, not the summary, and holds it against the result. In our own first run on a finished film it checked 69 wishes: 3 were missing and 8 had been quietly watered down.

It also works on an idea, on a prompt (two versions run, a blind judge picks) and on old code (one accuses, one defends). Two rounds at most. Works without a company too. The agents cost tokens like any other worker, so the default is one.

To find your words it reads the chat file that Claude Code keeps on your computer. It sends nothing anywhere.

## What you get

One folder, `company/`, with plain text files. You can read them. You do not have to.

- `STATE.md`: what is true now, and the next step
- `TODO.md`: the board. It is kept small: long texts, ideas and old finished things get files of their own
- `PRODUCT.md`: what it is, and what "good" means
- `PEOPLE.md`: who was hired, and how it went
- `DECISIONS.md`: what was decided, and why
- `team/`: a note from every worker

Your `CLAUDE.md` gets a short section, so that new sessions find the door. Changes are saved with Git. It is told never to push or publish anything unless you say so.

There are no meetings.

## Good to know

- **It is for work that takes more than one sitting.** For a quick fix just ask Claude. Nobody founds a company to change a light bulb.
- **Workers use up your plan or your credit**, each one its own share. At most two work at the same time, unless you say otherwise. The plugin itself is small: about 200 tokens in every session, and 2,000 to 4,000 more when you use it (estimate of Claude Code).
- **Not measured:** whether it is cheaper or better than one long chat. What it does is keep the project's memory in files.
- Claude asks for permission as it always does, for Git for example. This plugin only frees its own check script, which reads and changes nothing.
- Made for Windows, macOS and Linux. So far it was only tried on Windows. If it trips somewhere else, tell us.
- Git should be installed. With Node there is also a small check that finds forgotten work. Without Node it goes on without it.
- It pairs well with **live-deck** from the same marketplace: its agent list shows your workers by name, with their price and a timer for their memory. You can have one without the other.

## Closing the company

Delete the folder `company/` and the section "Company" in `CLAUDE.md`. Nobody has to be paid out.
