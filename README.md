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
3. **At the bench.** Three gestures run the whole protocol. A tap moves to the next step,
   checks off the next tube or reagent, or starts the step's timer. A double tap undoes. A hold
   records a voice note into the step. The context menu has one item, End Run. The run log
   (step times, tubes, notes) goes to Notion.

4. **Batches.** For N samples a master mix is made for N plus a spare (at least 10% over). The
   app computes each total from the checked per-sample volume with exact decimal arithmetic; the
   model never produces these numbers, and the server recomputes them for the log instead of
   taking them from the phone. On the lens the mix is added one reagent at a time, and an Each
   Tube step counts tubes 1 to N: a tap checks off the next one, so a tube or reagent cannot be
   skipped or done twice, and the log records when each was done.

5. **Timers in one tap.** On a step with a timer the footer reads "Tap: start 10 min". The
   first tap starts the protocol's own duration, the next tap moves on, and the countdown stays
   on the footer (up to three timers) while the next steps run. A timer still running is never
   started twice; a finished one can be run again on a later visit to its step.

6. **Voice notes.** Holding records from the glasses microphone until release (12 s cap). The
   server turns the clip into text and the note is pinned to the step that was on the lens when
   the hold began. A short hold, a refused microphone or a failed transcription still flags the
   step, so a deviation is never lost. Off until `STT_MODEL` is set.

7. **Printed protocols.** Setup > Take Photo reads a printed page into the protocol box. Check
   Steps stays locked until the scientist ticks "I checked every number" against the paper, and
   the text then goes through the same guard as pasted text. Off until `VISION_MODEL` is set.

![Master mix, one reagent at a time](docs/screenshots/lens-mix.png)
![Tube count on the lens](docs/screenshots/lens-tubes.png)

| Input on the glasses | Action |
|---|---|
| Tap | Check off the next tube or reagent, start the step's timer, or go to the next step |
| Double tap | Undo a fresh note, tube or reagent, or go back a step |
| Hold | Voice note into the step until release; with no words it flags the step |
| Context menu | End Run |
| Glasses off | Lens stops redrawing; on again, the current step comes back |

## Run locally

```bash
npm install
cp .env.example .env    # optional: model and Notion keys
npm run dev -w apps/api  # :8787
npm run dev              # :5191
npx evenhub-simulator "http://localhost:5191/?sample=run" --automation-port 9898
```

Without a model key the protocol is split line by line, with the same guard. `?sample` opens
the built-in sample protocol in review; `?sample=run` starts it straight away.

Notion and the paid voice and photo models belong to one lab, so the server takes calls to them
only with the lab's code: set `LAB_CODE` (8 characters or more) on the server and enter it once
under Lab Code in Setup on each phone. Splitting and checking a protocol needs no code.

## Package

```bash
npm run pack                                        # glovology.ehpk, guard on the phone
VITE_API_URL=https://api.example.com npm run pack   # with Notion through that server
```

The `.ehpk` for each version is attached to its GitHub release. A build with no server runs the
same number guard on the phone and leaves Notion, voice notes and photos off.

## Layout

- `packages/core`: number guard, step parser, run state. Pure functions, unit-tested.
- `apps/api`: Hono server for parsing, Notion read and run log, voice notes and photo import.
- `apps/web`: phone companion and the glasses renderer for the Even Hub SDK.

## Checks

`npm run verify` runs lint, typecheck, unit tests, design-token and duplication guards, and
the build. `npm run e2e` runs the sample protocol from review to a run, and a reload mid-run.
