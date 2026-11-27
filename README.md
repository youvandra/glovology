# Glovology

Glovology is a hands-free protocol runner for wet-lab work on Even Realities G2 glasses. Every
volume, time, temperature and speed shown on the lens is checked against the source protocol
before the run starts, so the number in front of the bench is the number the protocol wrote.

![Step on the lens](docs/screenshots/lens-step.png)

## How it works

1. **At the desk.** Paste a protocol or import a Notion page on the phone. A model splits it
   into short steps; the number guard compares every quantity in every step with its source
   sentence and blocks any step carrying a number the protocol does not contain.
2. **Review.** Blocked steps are edited and re-checked on the spot, flagged steps need a tick.
   Nothing reaches the lens until every step passes.
3. **At the bench.** Ring or temple taps move through steps, swipes start timers and show the
   protocol source, the context menu ends the run. Timer warnings go to Telegram and the run
   log (step times and notes) goes to Notion.

| Input on the glasses | Action |
|---|---|
| Tap | Next step |
| Double tap | Back, or undo a fresh note |
| Swipe down | Start the step's timers |
| Swipe up | Show the protocol sentence for 6 s |
| Context menu | Start timers, undo note, end run |
| Head down | Lens clears, running timers stay |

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
