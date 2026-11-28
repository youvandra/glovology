// The run itself. After approval the steps are fixed data: nothing in this file can change a
// step's text or numbers. Every function is pure (state in, state out) so the glasses page, the
// phone page and the tests drive the same logic with their own clock.

import type { Taker } from "./alert";
import type { GuardedStep } from "./guard";
import { clampSamples, mixLines, type StepScale } from "./scale";

export const UNDO_WINDOW_MS = 5_000;
/** Telegram warns this long before a timer ends. */
export const WARN_BEFORE_MS = 60_000;

export type Timer = {
  id: string;
  stepIndex: number;
  label: string;
  startedAt: number;
  endsAt: number;
  warned: boolean;
  done: boolean;
  /** Set when a teammate pressed "I've Got It" on the Telegram alert. */
  takenBy?: Taker;
  /** The server holds this timer and sends its Telegram alerts; the phone stays quiet for it. */
  held?: boolean;
};

export type Note = {
  id: string;
  stepIndex: number;
  text: string;
  at: number;
  /** Until this time the note can be undone; after it, the note is part of the record. */
  undoUntil: number;
};

export type StepVisit = { stepIndex: number; enteredAt: number; leftAt: number | null };

/**
 * One item checked off at a step, in the order it was done: a tube (or well, or sample) at an
 * "each" step, a reagent added at a "mix" step. 1-based.
 */
export type Mark = { stepIndex: number; item: number; at: number };

/** An approved step, with how it repeats across samples as marked in review. */
export type RunStep = GuardedStep & { scale?: StepScale };

export type Run = {
  id: string;
  protocolTitle: string;
  steps: readonly RunStep[];
  /** Samples this run is for; 1 means the protocol runs as written. */
  samples: number;
  current: number;
  startedAt: number;
  endedAt: number | null;
  visits: StepVisit[];
  timers: Timer[];
  notes: Note[];
  marks: Mark[];
};

export type Effect =
  | { type: "timer_warning"; timer: Timer }
  | { type: "timer_done"; timer: Timer }
  | { type: "note_committed"; note: Note }
  | { type: "run_ended"; run: Run };

export type Result = { run: Run; effects: Effect[] };

const same = (run: Run): Result => ({ run, effects: [] });

export class RunError extends Error {}

export function startRun(
  id: string,
  protocolTitle: string,
  steps: readonly RunStep[],
  now: number,
  samples = 1,
): Run {
  if (steps.length === 0) throw new RunError("A run needs at least one step.");
  if (steps.some((s) => s.status === "blocked")) {
    throw new RunError("A blocked step must be fixed before the run starts.");
  }
  return {
    id,
    protocolTitle,
    steps,
    samples: clampSamples(samples),
    current: 0,
    startedAt: now,
    endedAt: null,
    visits: [{ stepIndex: 0, enteredAt: now, leftAt: null }],
    timers: [],
    notes: [],
    marks: [],
  };
}

/** How a step repeats in this run. With one sample every step runs once. */
export function stepScale(run: Pick<Run, "steps" | "samples">, index: number): StepScale {
  if (run.samples < 2) return "once";
  return run.steps[index]?.scale ?? "once";
}

/** Items checked off so far at a step. */
export function marksDone(run: Pick<Run, "marks">, index: number): number {
  return run.marks.filter((m) => m.stepIndex === index).length;
}

/** Items a step is checked off by: each tube, or each reagent of the mix; 0 for a plain step. */
export function itemsAt(run: Pick<Run, "steps" | "samples">, index: number): number {
  const scale = stepScale(run, index);
  if (scale === "each") return run.samples;
  const step = run.steps[index];
  return scale === "mix" && step ? mixLines(step, "mix", run.samples).length : 0;
}

/** Items still to do at a step; the step cannot be passed until this is 0. */
export function itemsLeft(run: Run, index = run.current): number {
  return Math.max(0, itemsAt(run, index) - marksDone(run, index));
}

function moveTo(run: Run, target: number, now: number): Run {
  if (run.endedAt !== null || target === run.current) return run;
  const visits = run.visits.map((v) => (v.leftAt === null ? { ...v, leftAt: now } : v));
  visits.push({ stepIndex: target, enteredAt: now, leftAt: null });
  return { ...run, current: target, visits };
}

/**
 * At an "each" or "mix" step a tap checks off the next tube or reagent, so none can be skipped or
 * done twice; once every item is done the next tap moves on.
 */
export function next(run: Run, now: number): Result {
  if (run.endedAt !== null) return same(run);
  if (itemsLeft(run) > 0) {
    const item = marksDone(run, run.current) + 1;
    return same({ ...run, marks: [...run.marks, { stepIndex: run.current, item, at: now }] });
  }
  if (run.current >= run.steps.length - 1) return same(run);
  return same(moveTo(run, run.current + 1, now));
}

/** The newest mark at this step, if it was made within the undo window. */
function undoableMark(run: Run, now: number): Mark | null {
  const last = run.marks.at(-1);
  return last && last.stepIndex === run.current && now <= last.at + UNDO_WINDOW_MS ? last : null;
}

/** Unchecks an item checked by mistake a moment ago; otherwise goes back a step. */
export function back(run: Run, now: number): Result {
  if (run.endedAt !== null) return same(run);
  if (undoableMark(run, now)) return same({ ...run, marks: run.marks.slice(0, -1) });
  if (run.current === 0) return same(run);
  return same(moveTo(run, run.current - 1, now));
}

/** Starts the current step's timers that are not already running. */
export function startTimers(run: Run, now: number): Result {
  if (run.endedAt !== null) return same(run);
  const step = run.steps[run.current];
  if (!step) return same(run);
  // A slot is the step's i-th timer; a slot already running is not started twice. A finished
  // slot may run again (a second spin), under a new id so alerts and takers never mix them up.
  const slot = (t: Timer) => t.id.split(":").slice(0, 2).join(":");
  const running = new Set(run.timers.filter((t) => !t.done).map(slot));
  const added: Timer[] = step.timers
    .map((t, i) => ({
      id: `${run.current}:${i}:${run.timers.length + i}`,
      stepIndex: run.current,
      label: t.label,
      startedAt: now,
      endsAt: now + t.seconds * 1000,
      warned: t.seconds * 1000 <= WARN_BEFORE_MS,
      done: false,
    }))
    .filter((t) => !running.has(slot(t)));
  return same({ ...run, timers: [...run.timers, ...added] });
}

/** `stepIndex` pins a note to the step it was spoken at, when its text arrives a moment later. */
export function addNote(run: Run, text: string, now: number, stepIndex = run.current): Result {
  const clean = text.trim();
  if (run.endedAt !== null || clean.length === 0) return same(run);
  const note: Note = {
    id: `n${run.notes.length + 1}-${now}`,
    stepIndex: Math.min(Math.max(stepIndex, 0), run.steps.length - 1),
    text: clean,
    at: now,
    undoUntil: now + UNDO_WINDOW_MS,
  };
  return same({ ...run, notes: [...run.notes, note] });
}

/** Removes the newest note if its undo window is still open. */
export function undoNote(run: Run, now: number): Result {
  const last = run.notes.at(-1);
  if (!last || now > last.undoUntil) return same(run);
  return same({ ...run, notes: run.notes.slice(0, -1) });
}

/**
 * Advances the clock: warns before timers end, marks them done, and commits notes whose undo
 * window closed. Call it on every tick; it returns each effect once.
 */
export function tick(run: Run, now: number, lastTick: number): Result {
  const effects: Effect[] = [];
  const timers = run.timers.map((t) => {
    if (t.done) return t;
    let updated = t;
    if (!t.warned && now >= t.endsAt - WARN_BEFORE_MS) {
      updated = { ...updated, warned: true };
      effects.push({ type: "timer_warning", timer: updated });
    }
    if (now >= t.endsAt) {
      updated = { ...updated, warned: true, done: true };
      effects.push({ type: "timer_done", timer: updated });
    }
    return updated;
  });
  for (const note of run.notes) {
    if (note.undoUntil > lastTick && note.undoUntil <= now) effects.push({ type: "note_committed", note });
  }
  return { run: { ...run, timers }, effects };
}

export function endRun(run: Run, now: number): Result {
  if (run.endedAt !== null) return same(run);
  const visits = run.visits.map((v) => (v.leftAt === null ? { ...v, leftAt: now } : v));
  const ended: Run = { ...run, endedAt: now, visits };
  return { run: ended, effects: [{ type: "run_ended", run: ended }] };
}

/** Records who took a timer from Telegram. The first taker stays; unknown ids change nothing. */
export function markTaken(run: Run, timerId: string, taker: Taker): Run {
  let changed = false;
  const timers = run.timers.map((t) => {
    if (t.id !== timerId || t.takenBy) return t;
    changed = true;
    return { ...t, takenBy: taker };
  });
  return changed ? { ...run, timers } : run;
}

/** Marks whether the server holds a timer's alerts. Unknown ids change nothing. */
export function setHeld(run: Run, timerId: string, held: boolean): Run {
  let changed = false;
  const timers = run.timers.map((t) => {
    if (t.id !== timerId || Boolean(t.held) === held) return t;
    changed = true;
    return { ...t, held };
  });
  return changed ? { ...run, timers } : run;
}

/** Running timers, soonest first. */
export function activeTimers(run: Run): Timer[] {
  return run.timers.filter((t) => !t.done).sort((a, b) => a.endsAt - b.endsAt);
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(h > 0 ? 2 : 1, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
