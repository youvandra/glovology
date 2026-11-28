# Glovology

Glovology is a hands-free protocol runner for wet-lab work on Even Realities G2 glasses. Every
volume, time, temperature and speed shown on the lens is checked against the source protocol
before the run starts, so the number in front of the bench is the number the protocol wrote.

![Step on the lens](docs/screenshots/lens-step.png)

## The problem

A graduate student made the sodium hydroxide lysis solution for a plasmid prep at 10 times the
protocol amount and got no DNA ([The Scientist](https://www.the-scientist.com/a-miscalculated-step-71962)).
Another used 25 mM MgCl2 where the PCR protocol said 50 mM and lost several days finding the cause
([The Scientist](https://www.the-scientist.com/the-christmas-mix-up-71448)).

Lab safety rules keep the protocol away from gloved hands. Warwick, UCL and Harvard all require
gloves off before anyone touches a phone, so the sheet sits across the bench and each number reaches
the pipette through memory. Copying a number by hand goes wrong nearly 4 times in 100 in clinical
settings ([JAMIA](https://academic.oup.com/jamia/article/26/3/269/5287977), 6,930 entries). Written
protocols also leave gaps: none of 193 published cancer-biology experiments had enough detail to repeat
([Errington et al. 2021](https://elifesciences.org/articles/67995)).

Hands-free lab tools exist. LabTwin and LabVoice take spoken notes, Benchly reads protocol steps aloud,
and LabOS from Stanford watches the bench through a headset camera with a large vision model. Glovology
adds the check they skip. Every number on the lens is matched against the protocol sentence it came
from before the run starts, on everyday glasses with no camera.

## How it works

1. **At the desk.** Paste a protocol or import a Notion page on the phone. A model splits it
   into short steps; the number guard compares every quantity in every step with its source
   sentence and blocks any step with a number missing from that sentence.
2. **Review.** Blocked steps are edited and re-checked on the spot, flagged steps need a tick.
   Nothing reaches the lens until every step passes. Set the number of samples and mark each
   step Once, Master Mix or Each Tube (suggested from the protocol's own words).
3. **At the bench.** Ring or temple taps move through steps, swipes start timers and show the
   protocol source, the context menu ends the run. The run log (step times and notes) goes to
   Notion.

4. **Batches.** For N samples a master mix is made for N plus a spare (at least 10% over). The
   app computes each total from the checked per-sample volume with exact decimal arithmetic; the
   model never produces these numbers, and the server recomputes them for the log instead of
   taking them from the phone. On the lens the mix is added one reagent at a time, and an Each
   Tube step counts tubes 1 to N: a tap checks off the next one, so a tube or reagent cannot be
   skipped or done twice, and the log records when each was done.

5. **Timers on Telegram.** A started timer is handed to the server, which posts the one-minute
   warning and the done alert to the lab's Telegram group, so they arrive with the phone locked
   or the Even app closed. Each alert has an I've Got It button. The first teammate to press it
   is named on the lens ("10 min 4:12 (Rina)"), on the phone and in the Notion log, and the
   Telegram message is updated so nobody else walks over. The log takes that name from the
   server's own record of the press, never from the phone; the webhook checks Telegram's secret
   token and the lab's chat.

![Master mix, one reagent at a time](docs/screenshots/lens-mix.png)
![Tube count on the lens](docs/screenshots/lens-tubes.png)

| Input on the glasses | Action |
|---|---|
| Tap | Next step, or check off the next tube or reagent |
| Double tap | Back, or undo a fresh note, tube or reagent |
| Swipe down | Start the step's timers |
| Swipe up | Show the protocol sentence for 6 s |
| Hold | Flag a deviation now (details added from the phone), undo with a double tap |
| Context menu | Start timers, undo note, end run |
| Head down | Lens clears, running timers stay |
| Glasses off | Lens stops redrawing; on again, the current step comes back |

## Run locally

```bash
npm install
cp .env.example .env    # optional: model, Notion and Telegram keys
npm run dev -w apps/api  # :8787
npm run dev              # :5191
npx evenhub-simulator "http://localhost:5191/?sample=run" --automation-port 9898
```

Without a model key the protocol is split line by line, with the same guard. `?sample` opens
the built-in sample protocol in review; `?sample=run` starts it straight away.

Telegram and Notion belong to one lab, so the server takes calls to them only with the lab's
code: set `LAB_CODE` (8 characters or more) on the server and enter it once under Lab Code in
Setup on each phone. Splitting and checking a protocol needs no code.

For the I've Got It button, set `TELEGRAM_WEBHOOK_SECRET` (any random string) and point the bot
at the server once: `npm run telegram:webhook -- https://your.domain`. Without Telegram the phone
sends plain alerts itself.

## Package

```bash
npm run pack                                        # glovology.ehpk, guard on the phone
VITE_API_URL=https://api.example.com npm run pack   # with Notion and Telegram through that server
```

The `.ehpk` for each version is attached to its GitHub release. A build with no server runs the
same number guard on the phone and leaves Notion and Telegram off.

## Layout

- `packages/core`: number guard, step parser, run state. Pure functions, unit-tested.
- `apps/api`: Hono server for parsing, Notion read and run log, Telegram alerts.
- `apps/web`: phone companion and the glasses renderer for the Even Hub SDK.

## Checks

`npm run verify` runs lint, typecheck, unit tests, design-token and duplication guards, and
the build. `npm run e2e` runs the sample protocol from review to a run, and a reload mid-run.
