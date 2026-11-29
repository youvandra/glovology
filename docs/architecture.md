# Glovology architecture

## 1. What Glovology is

Glovology runs a wet-lab protocol on Even Realities G2 glasses. The scientist loads the protocol on
the phone at the desk, a model drafts short steps, and a deterministic **number guard** decides what
may reach the lens. At the bench the run is fixed data: three gestures move through it, and the
phone keeps the record and sends it to Notion at the end.

The rule the whole design serves: **every number on the lens was matched against the protocol
sentence it came from, by code, before the run started.**

## 2. Components

```
 phone (Even app WebView)                                  server (glovology.web.id)
 ┌──────────────────────────────────────────┐             ┌─────────────────────────────────┐
 │ apps/web companion: Setup, Review, Run   │── /api ────►│ apps/api (Hono, loopback :8806) │
 │   packages/core: guard, run state, scale │             │   packages/core: same guard      │
 │ glasses layer: lens.ts, input.ts, view.ts│             │   model (OpenAI-compatible)      │
 └──────────────┬───────────────────────────┘             │   Notion API                     │
                │ Even Hub SDK bridge                      └─────────────────────────────────┘
                ▼
       G2 lens 576×288: header, step, next step, footer, plate image; touchpad + mic
```

| Part            | Code                       | Job                                                                       |
| --------------- | -------------------------- | ------------------------------------------------------------------------- |
| Number guard    | `packages/core/src/guard.ts`, `quantities.ts` | Reads every quantity and bare number; blocks any the source sentence lacks |
| Step parser     | `packages/core/src/parse.ts` | Model prompt, reply reader, and a line splitter that needs no model        |
| Run state       | `packages/core/src/runner.ts` | Pure functions: visits, timers, notes, tube and reagent marks, undo        |
| Batches         | `packages/core/src/scale.ts` | Master mix for N samples in exact decimals; well names past 12 samples     |
| Record          | `packages/core/src/record.ts` | The run as text; which notes and marks belong to which step visit          |
| Lens            | `apps/web/src/glasses/`    | What the lens shows (`view.ts`), drawing (`lens.ts`), gestures (`input.ts`), plate image, voice clip |
| Companion       | `apps/web/src/features/`   | Setup, Review, Run screens; the landing page                               |
| API             | `apps/api/src/`            | `app.ts` wires middleware (CORS, body size, per-client rate, lab code, errors) to `routes/` (parse, Notion, media); `services/` call the model, Notion and the media models; `env.ts` checks every variable at start |

The phone imports the same `packages/core` the server runs, so a build with no server still splits
and guards a protocol on the phone.

## 3. Design principle: the model drafts, code decides

1. **Draft.** The model (or, with no model, the line splitter) returns steps as
   `{ text, source }`: a short instruction and the protocol sentence it quotes.
2. **Guard.** For each step, code checks that the quoted source is in the protocol (after folding
   quotes, µ/μ/u, dashes and spacing), then extracts every quantity and bare number from the step
   and from its source. A number in the step that the source lacks blocks the step. Number words
   count as digits ("ten" = 10), `1.0 mL` equals `1 mL`, and a temperature typed as `4C` or `-80
   degrees` is read as one.
3. **Review.** A blocked step is edited and re-checked on the spot; a flagged step (a dropped
   quantity, a value outside the usual bench range) needs a person's tick. The run starts only when
   no step is blocked.
4. **Run.** After approval the steps are fixed. Timers come from durations the guard verified,
   never from model output. Master-mix totals are computed by code from checked per-sample volumes
   and recomputed wherever they are shown or logged.

Consequences:

- A model that invents, moves or rescales a number produces a blocked step, never a wrong lens.
- The server holds no state the lens depends on: the guard runs again on the phone when offline.
- Nothing derived (totals, well names) is stored and trusted later; it is recomputed from checked data.

## 4. Run state machine

```mermaid
stateDiagram-v2
    [*] --> Review: protocol parsed and guarded
    Review --> Review: edit a step (re-guarded)
    Review --> Step: approve (no step blocked)
    Step --> Step: tap checks off a tube or reagent
    Step --> Timing: tap on a step whose timer is due
    Timing --> Step: tap moves on (timer keeps running)
    Step --> Step: tap moves on, double tap goes back
    Step --> Step: hold adds a voice note (5 s undo)
    Step --> Ended: menu End Run
    Ended --> [*]: run log saved to Notion, or copied
```

A step's timer is **due** when the step has a timer, none of its timers was started since the step
was entered, and none is still running from an earlier visit (`timerDue` in `runner.ts`).

## 5. Gestures

| Input       | Action                                                                                 |
| ----------- | -------------------------------------------------------------------------------------- |
| Tap         | Check off the next tube or reagent; else start the step's timer if due; else next step |
| Double tap  | Undo a note, tube or reagent made in the last 5 s; else go back a step                 |
| Hold        | Record from the glasses microphone until release (12 s cap); the text becomes a note   |
| Menu        | End Run                                                                                |
| Glasses off | Lens stops redrawing; on again, every line is sent fresh                               |

Event shapes observed on evenhub-simulator 0.9.5: a tap arrives with no event type (protobuf drops
`CLICK_EVENT = 0`), double tap is 3, hold 9 and release 10. Swipes are ignored.

## 6. Invariants

1. A run starts only when no step is blocked (`canStart`).
2. Every quantity and bare number in an approved step appears in that step's source sentence, and
   that sentence appears in the protocol.
3. After approval no step's text or numbers change; the run functions take steps as read-only data.
4. A timer's duration comes from a verified duration in the step, never from model output.
5. A master-mix total equals the checked per-sample volume times `N + max(1, ceil(N / 10))`,
   computed in exact decimals, and the server recomputes it for the log.
6. A timer still running is never started twice.
7. The lens shows Greek mu (U+03BC) wherever the protocol has the micro sign (U+00B5), which the G2
   font lacks; the guard runs on the original text.

## 7. Threat model

Test names are `it(...)` cases in the files named.

| #   | Source of the wrong number           | Defence                                             | Test                                                                 |
| --- | ------------------------------------ | --------------------------------------------------- | -------------------------------------------------------------------- |
| 1   | Model invents a number               | A number the source lacks blocks the step          | `guard.test.ts` blocks a number the protocol never gave              |
| 2   | Model swaps a unit                   | Unit mismatch blocks and names the source's unit    | `guard.test.ts` blocks a unit swap and says what the protocol has    |
| 3   | Model moves a value to another reagent | One-to-one pairing within the sentence            | `guard.test.ts` blocks a value moved onto another reagent in the same sentence |
| 4   | Model quotes a sentence the protocol lacks | Source must be found in the protocol           | `guard.test.ts` blocks a source quote that is not in the protocol    |
| 5   | Model spells a number                | Number words read as digits                         | `guard.test.ts` checks spelled numbers like digits                   |
| 6   | Model drops a quantity or count      | Flag; a person ticks it in review                   | `guard.test.ts` flags a quantity the step dropped, without blocking it |
| 7   | A lost minus on a temperature        | `-80` and `80` differ                               | `guard.test.ts` blocks a lost minus sign on a temperature            |
| 8   | Model output skips the guard         | The API guards every model reply before answering   | `app.test.ts` guards model steps and blocks an invented number       |
| 9   | A blocked step reaches the run       | `startRun` refuses                                  | `runner.test.ts` refuses to start with a blocked step                |
| 10  | Float error in a master mix          | Exact decimal multiply                              | `scale.test.ts` multiplies exactly, with no float tail               |
| 11  | A tube is skipped or done twice      | One mark per tap, in order; step passes only when all are done | `runner.test.ts` marks one tube per tap and moves on only after the last |
| 12  | The lens drops µ and shows "250 L"   | µ mapped to Greek mu for drawing                    | `glasses.test.ts` swaps the micro sign the G2 font lacks for Greek mu |
| 13  | A forged run log names a step the run lacks | zod schema refuses it                        | `app.test.ts` keeps samples and marks, and refuses a mark on a step the run does not have |
| 14  | Anyone spends the lab's model or writes its Notion | Lab code on Notion, voice and photo routes | `app.test.ts` refuses Notion, voice and photo routes without the right code |
| 16  | A forged or altered Notion connection | AES-GCM tag check; 401                             | `notion-connect.test.ts` refuses an altered connection, and still needs the lab code without one |
| 17  | A replayed or late sign-in            | Sealed state with a 10-minute expiry; pair taken once | `notion-connect.test.ts` refuses an expired or forged sign-in state and a bad pair id |
| 15  | A photo misread                      | Check Steps stays locked until "I checked every number" is ticked, then the same guard | Manual (Setup screen) |

The guard checks numbers. A wrong reagent name with the right volume passes it.

## 8. Trust model

1. **The model** drafts only. It is trusted for nothing the lens shows unchecked.
2. **The server** holds the model and Notion keys behind a lab code and daily caps; the packaged
   app holds no key.
3. **The protocol** is trusted as written: the guard proves the lens matches it, and cannot prove
   the protocol right.
4. **The phone** keeps the run (Even host storage and WebView localStorage) until Notion has it.
5. **Notion connections.** With Connect Notion, Notion's own consent screen limits the token to the
   pages the user picked. The server seals the token (AES-256-GCM, key `NOTION_SEAL_KEY`) and hands
   the blob to the phone through a one-time pairing (random 128-bit id, 10 minutes); it stores no
   token. Losing the seal key logs every phone out of Notion and exposes nothing.

## 9. Constants

| Name                         | Value                                                      | Where                         |
| ---------------------------- | ---------------------------------------------------------- | ----------------------------- |
| Undo window                  | 5 s                                                        | `UNDO_WINDOW_MS`, `runner.ts` |
| Timer warning                | 1 min before the end                                       | `WARN_BEFORE_MS`, `runner.ts` |
| Samples per run              | 1 to 96; wells named A1-H12 past 12                        | `MAX_SAMPLES`, `scale.ts`     |
| Master mix factor            | `N + max(1, ceil(N / 10))`                                 | `mixFactor`, `scale.ts`       |
| Voice note                   | 12 s on the glasses, 15 s server cap, 0.4 s minimum         | `voice.ts`, `routes/media.ts` |
| Protocol size                | 30,000 characters                                          | `MAX_PROTOCOL_CHARS`, `routes/context.ts` |
| Daily caps (all clients)     | parse 300, Notion read 300, run log 100, voice 300, photo 40 | `DAILY_CAPS`, `rate-limit.ts` |
| Per client                   | 30 POST per minute                                         | `PER_MINUTE`, `rate-limit.ts` |
| Lens                         | 576×288; footer shows up to 3 timers; a done timer stays 30 s | `view.ts`, `lens.ts`       |

## 10. Server routes

| Route                       | Lab code | Job                                                         |
| --------------------------- | -------- | ----------------------------------------------------------- |
| `GET /api/health`           | no       | `{ ok: true }`                                              |
| `POST /api/parse`           | no       | Model draft (line splitter when no model or cap), then the guard |
| `GET /api/notion/connect`   | no       | Starts Connect Notion: redirects to Notion with a sealed, 10-minute state |
| `GET /api/notion/callback`  | no       | Trades Notion's code for a token, seals it, parks it under the pair id |
| `GET /api/notion/pair/:id`  | no       | Hands the sealed connection to the phone, once              |
| `POST /api/notion/protocol` | own connection, or lab code | Reads a page the user picked; with the lab token, a page under `NOTION_PROTOCOL_ROOT` only |
| `POST /api/notion/run-log`  | own connection, or lab code | Writes the run log page: one table row per step visit, rows in batches of 100 |
| `POST /api/voice`           | yes      | 16 kHz mono WAV in, text out; off until `STT_MODEL` is set  |
| `POST /api/photo`           | yes      | Image data URL in, protocol text out; off until `VISION_MODEL` is set |
