# Glovology

**Wet-lab protocol steps on Even Realities G2 glasses, every number checked against the protocol
before the run starts.** Gloves stay on: a tap moves on, checks off a tube or starts the step's
timer, and the run log lands in Notion.

[Demo video](https://www.youtube.com/watch?v=0gVzz7AdZFk) ·
[Try the sample run](https://glovology.web.id/?sample=run) · [Site](https://glovology.web.id) ·
[Glasses package (.ehpk)](https://github.com/youvandra/glovology/releases/latest) ·
[Notion run log](https://www.notion.so/427c84df28ad817fbbc5e26f779d249e) ·
[Architecture](docs/architecture.md) · Track: AI Assistants & Work (Notion)

![A step on the lens: the step, the next step, and a tap that starts the 3 min spin](docs/screenshots/lens-tap-timer.png)

## Why

A graduate student made the lysis solution for a plasmid prep at 10 times the protocol amount and
got no DNA ([The Scientist](https://www.the-scientist.com/a-miscalculated-step-71962)). Another used
25 mM MgCl2 where the protocol said 50 mM and lost days finding the cause
([The Scientist](https://www.the-scientist.com/the-christmas-mix-up-71448)).

Lab safety rules keep the protocol away from gloved hands: Warwick, UCL and Harvard require gloves
off before anyone touches a phone. The sheet sits across the bench and each number reaches the
pipette through memory. Copying a number by hand goes wrong in 3.7% of entries in clinical settings
([JAMIA](https://academic.oup.com/jamia/article/26/3/269/5287977), 6,930 entries), and none of 193
published cancer-biology experiments had enough detail to repeat
([Errington et al. 2021](https://elifesciences.org/articles/67995)).

Putting the protocol on glasses moves the number closer. A model that drafts the steps can also
change one. Glovology lets the model draft and lets code decide: on 20 public protocols, **0 of 807**
deliberately corrupted numbers reached the lens, with 0 correct steps blocked
([`eval/RESULTS.md`](eval/RESULTS.md), recomputed by `npm run eval`).

## How It Works

1. **Draft.** Paste a protocol, import a Notion page, or photograph a printed one. A model splits
   it into short steps, each quoting the protocol sentence it came from. With no model, a line
   splitter does it.
2. **Guard.** Code extracts every volume, time, temperature, speed, concentration and bare number
   from each step and from its sentence. A number the sentence lacks **blocks** the step; a dropped
   quantity or an unusual value **flags** it. The scientist fixes or ticks them on the phone, and the
   run starts only when nothing is blocked.
3. **Run.** The steps are now fixed. Three gestures on the glasses run the protocol, and the end of
   the run writes a log page to Notion: one row per step with its times, tubes and notes.

**Your own Notion.** Setup has **Connect Notion**: you sign in to Notion and pick the pages Glovology
may use, and from then on protocols import from them and run logs land under the one titled "Run
Logs" (else the first page you picked). Notion's token comes back sealed with a key only the server
has; the phone keeps the sealed copy and the server keeps none. A lab that hosts its own server can
instead set one lab token and hand out a lab code.

```mermaid
flowchart LR
    P[Protocol text, Notion page or photo] --> M[Model drafts steps<br/>each quotes its sentence]
    M --> G{Number guard}
    G -- number missing from sentence --> B[Blocked: fix on phone]
    B --> G
    G -- dropped or unusual --> F[Flagged: tick on phone]
    G -- every number matched --> L[Lens]
    F --> L
    L --> N[Run log page in Notion]
```

| On the glasses | What it does                                                                    |
| -------------- | ------------------------------------------------------------------------------- |
| Tap            | Check off the next tube or reagent; else start the step's timer; else next step |
| Double tap     | Undo a note, tube or reagent from the last 5 s; else go back a step             |
| Hold           | Voice note from the glasses microphone, pinned to the step                      |
| Menu           | End Run                                                                         |

**Batches.** For N samples the master mix is made for N plus a spare (at least 10% over). Each
total is computed in exact decimals from a per-sample volume the guard already checked; the model
never produces it, and the server recomputes it for the log. The lens adds the mix one reagent per
tap, and an each-tube step shows a plate map that fills as tubes are checked off (wells A1-H12 past
12 samples), so no tube is skipped or done twice.

![Master mix for 8 samples, one reagent per tap](docs/screenshots/lens-mix.png)

## Verify It Yourself

One command runs the checks below. The live checks need `curl` and `jq`; the guard and run checks
need `npm ci` first. It signs nothing and spends nothing:

```console
$ git clone https://github.com/youvandra/glovology.git && cd glovology && npm ci && scripts/verify.sh
== The live site (https://glovology.web.id)
PASS  the site serves the companion and landing
PASS  the API answers
PASS  the API splits and checks a protocol with no key or code
      offline 2 steps, canStart true, timers 5 min
PASS  Notion refuses a phone without the lab code
      POST /api/notion/protocol -> 403
== The number guard
PASS  a number the protocol never gave is blocked
PASS  a unit swap is blocked and names what the protocol has
PASS  a value moved onto another reagent is blocked
PASS  a model step the API returns goes through the same guard
PASS  20 OpenWetWare protocols: no corrupted number reaches the lens
      Wrong numbers reaching the lens: 0 of 807 corrupted steps (eval/RESULTS.md reproduced unchanged)
== The run
PASS  a run cannot start while any step is blocked
PASS  the first tap on a timed step starts its timer, the next moves on
PASS  master mix totals are exact decimals computed by code
PASS  the lens draws Greek mu, since the G2 font lacks the micro sign
PASS  a forged Notion connection is refused, and the lab's Notion still needs the code
PASS  a run log naming a step the run lacks is refused

ALL CHECKS PASSED (15/15)
```

Each `PASS` prints the value it read or the test it ran (shortened here; run the script for all
of it). The eval's corruptions are scripted: changed value, swapped unit, invented number, dropped
quantity, and the same value rewritten (`1.0 mL` for `1 mL`, which must pass). The threat table, one
row per way a wrong number could reach the lens with its test, is
[`docs/architecture.md`](docs/architecture.md) §7.

## Check by Criterion

| Criterion      | Where Glovology shows it                                                                                                            |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Usefulness     | Gloves stay on for the whole run, and the number on the lens is proven to be the protocol's ([Why](#why))                          |
| Read and write | Connect Notion (OAuth, the user picks pages); reads a protocol from a Notion page and writes the run log back as a Notion page with a row per step visit (`apps/api/src/routes/notion.ts`, `services/notion.ts`) |
| Technical      | Deterministic guard over model output, exact-decimal batches, Gray8 plate image, glasses mic to text (`packages/core`, `apps/web/src/glasses`) |
| UX             | Three gestures; the footer always says what the next tap does ("Tap: start 3 min"); 5 s undo                                       |
| Safety         | Nothing reaches the lens unchecked; keys stay on the server behind a lab code; no video is recorded                                |

## Try It in Two Minutes

No glasses, no account: open [glovology.web.id/?sample=run](https://glovology.web.id/?sample=run).
The phone page mirrors the lens, and **Start 3 min**, **Next Step** and **Check Off** do what the
taps do. [`?sample`](https://glovology.web.id/?sample) opens the sample in review instead: edit a
step to a wrong number and watch it block.

In the Even Hub simulator:

```console
$ npm ci && (npm run dev -w apps/api &) && npm run dev
$ npx evenhub-simulator "http://localhost:5191/?sample=run" --automation-port 9898
$ curl -s -X POST localhost:9898/api/input -H 'content-type: application/json' -d '{"action":"click"}'   # tap: starts the 3 min timer
```

## Run Locally

Node 24 (as in `.github/workflows/verify.yml`), npm workspaces.

```console
$ npm ci
$ npm test
 Test Files  14 passed (14)
      Tests  118 passed (118)
$ npm run verify        # lint, typecheck, tests, design-token and duplicate guards, build
$ npx playwright test   # 6 browser tests: sample review to run, reload mid-run, master mix
```

Without a model key the protocol is split line by line, with the same guard. `.env.example`
lists every variable; the API reads them in one place (`apps/api/src/env.ts`), and each missing
integration answers in plain words instead of failing at start. Connect Notion needs a Notion
public integration (redirect URI `<PUBLIC_URL>/api/notion/callback`) and `NOTION_SEAL_KEY`. The
lab's own Notion token, voice notes and photo import need the lab's code: set `LAB_CODE` (8
characters or more) on the server and enter it once under Lab Code in Setup.

```console
$ npm run pack                                        # glovology.ehpk, guard on the phone only
$ VITE_API_URL=https://glovology.web.id npm run pack  # with Notion, voice and photos through the server
```

## Codemap

| Path                    | What lives there                                                     | Open first      |
| ----------------------- | -------------------------------------------------------------------- | --------------- |
| `packages/core`         | Number guard, step parser, run state, batches, run record            | `src/guard.ts`  |
| `apps/web/src/glasses`  | Lens view, drawing through the Even Hub SDK, gestures, plate, voice | `view.ts`       |
| `apps/web/src/features` | Companion: Setup, Review, Run; the landing page                      | `run/useRun.ts` |
| `apps/api`              | Hono API: `routes/`, `middleware/` (rate, lab code, errors), `services/` (model, Notion, media) | `src/app.ts`    |
| `eval`                  | 20 OpenWetWare protocols and the guard's results on them             | `RESULTS.md`    |
| `scripts`               | `verify.sh`, `eval.ts`, `pack.mjs`                                   | `verify.sh`     |

## Invariants and Trust

What cannot happen, enforced in code ([`docs/architecture.md`](docs/architecture.md) §6-8):

- A run starts only when no step is blocked.
- Every number on the lens appears in the protocol sentence its step quotes.
- After approval no step's text or numbers change.
- A timer's duration comes from a checked duration in the step, never from model output.
- Master-mix totals are computed by code in exact decimals and recomputed for the log.

What you trust today:

- **The protocol as written.** The guard proves the lens matches the protocol and cannot prove the
  protocol right. A wrong reagent name with the right volume passes it.
- **The server** holds the model key and the Notion integration's secret, behind daily caps. It keeps
  no user's Notion token: each one is sealed (AES-256-GCM) and lives on that user's phone. The
  glasses package holds no key.

## Even Hub Pieces

| Piece                                    | Job here                                                    | Code                                  |
| ---------------------------------------- | ----------------------------------------------------------- | ------------------------------------- |
| Text containers (4) and the context menu | Header, step, next step, footer; menu with End Run          | `apps/web/src/glasses/lens.ts`        |
| Image container, Gray8 raw data          | 288×144 plate map beside each-tube steps                    | `apps/web/src/glasses/plate.ts`       |
| Touchpad events                          | Tap, double tap, hold, release                              | `apps/web/src/glasses/input.ts`       |
| `audioControl`, glasses mic at 16 kHz    | Voice notes                                                 | `apps/web/src/glasses/voice.ts`       |
| `onDeviceStatusChanged` (wearing)        | No redraws while the glasses are off                        | `apps/web/src/features/run/useRun.ts` |
| Host storage                             | The run survives a restart                                  | `apps/web/src/features/run/store.ts`  |
| `evenhub pack` and `app.json` permissions | `.ehpk` declaring network, glasses microphone, camera and album | `scripts/pack.mjs`                |

## What Is Real Today

| Piece                     | Status                                                                                        |
| ------------------------- | --------------------------------------------------------------------------------------------- |
| Guard, run, batches       | Working: 118 unit tests, 6 browser tests, 0 of 807 on the offline eval                        |
| Glasses                   | Checked in evenhub-simulator 0.9.5 through its automation API; no G2 hardware has run it      |
| Site and API              | Live at glovology.web.id; parsing runs the line splitter (no model key on the server yet)     |
| Notion import and run log | Working live: on 29 Nov a run connected a workspace through OAuth, imported the miniprep page and wrote its run log back, one table row per step visit |
| Voice notes, photo import | Built and checked against a stand-in model server; off on the live server until a model is set |
| The model on 20 protocols | Pending; the offline eval measures the guard with scripted corruptions                        |

A full voice hold cannot be automated in the simulator (its `long_press` sends press and release
together); a manual hold in the simulator window sent PCM.

## Prior Art

| Work              | Difference                                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------------------------ |
| LabTwin, LabVoice | Voice notes and assistants at the bench; Glovology shows the step and checks its numbers                     |
| Benchly           | Reads protocol steps aloud; nothing checks the numbers it reads                                              |
| LabOS (Stanford)  | A headset camera and a large vision model watch the bench; Glovology runs on everyday glasses with no camera and checks numbers before the run |

## Disclosures

- AI use: Claude Code assisted with code, tests and docs. The guard rules, the run design and every
  deploy were reviewed and run by the builder, with each change gated by `npm run verify`.
- Baseline: Glovology's code was written during the hackathon; the first commit is dated 27 Nov 2026.
- Libraries: Even Hub SDK 0.0.16 and evenhub-cli; React 19, Vite 8, Tailwind CSS 4, Motion and
  Phosphor icons for the web; Hono for the API; zod; Vitest and Playwright. Versions are pinned in
  each `package.json` and `package-lock.json`.
- Model: the server calls an OpenAI-compatible endpoint set by `LLM_BASE_URL` and `LLM_MODEL`.
- Data: the 20 eval protocols are from OpenWetWare (CC BY-SA 3.0); sources in
  [`eval/protocols/SOURCES.md`](eval/protocols/SOURCES.md).
- Design: the landing's layout and type scale follow the Atomis Framer template; lab photos are from
  Wikimedia Commons, credited on each card.
- License: MIT, see [LICENSE](LICENSE).
