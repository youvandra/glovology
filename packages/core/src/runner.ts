// The run itself. After approval the steps are fixed data: nothing in this file can change a
// step's text or numbers. Every function is pure (state in, state out) so the glasses page, the
// phone page and the tests drive the same logic with their own clock.

import type { GuardedStep } from "./guard";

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

export type Run = {
  id: string;
  protocolTitle: string;
  steps: readonly GuardedStep[];
  current: number;
  startedAt: number;
  endedAt: number | null;
  visits: StepVisit[];
  timers: Timer[];
  notes: Note[];
};

export type Effect =
  | { type: "timer_warning"; timer: Timer }
  | { type: "timer_done"; timer: Timer }
  | { type: "note_committed"; note: Note }
  | { type: "run_ended"; run: Run };

export type Result = { run: Run; effects: Effect[] };

const same = (run: Run): Result => ({ run, effects: [] });

export class RunError extends Error {}

export function startRun(id: string, protocolTitle: string, steps: readonly GuardedStep[], now: number): Run {
  if (steps.length === 0) throw new RunError("A run needs at least one step.");
  if (steps.some((s) => s.status === "blocked")) {
    throw new RunError("A blocked step must be fixed before the run starts.");
  }
  return {
    id,
    protocolTitle,
    steps,
    current: 0,
    startedAt: now,
    endedAt: null,
    visits: [{ stepIndex: 0, enteredAt: now, leftAt: null }],
    timers: [],
    notes: [],
  };
}

function moveTo(run: Run, target: number, now: number): Run {
  if (run.endedAt !== null || target === run.current) return run;
  const visits = run.visits.map((v) => (v.leftAt === null ? { ...v, leftAt: now } : v));
  visits.push({ stepIndex: target, enteredAt: now, leftAt: null });
  return { ...run, current: target, visits };
}

export function next(run: Run, now: number): Result {
  if (run.current >= run.steps.length - 1) return same(run);
  return same(moveTo(run, run.current + 1, now));
}

export function back(run: Run, now: number): Result {
  if (run.current === 0) return same(run);
  return same(moveTo(run, run.current - 1, now));
}

/** Starts the current step's timers that are not already running. */
export function startTimers(run: Run, now: number): Result {
  if (run.endedAt !== null) return same(run);
  const step = run.steps[run.current];
  if (!step) return same(run);
  const running = new Set(run.timers.filter((t) => !t.done).map((t) => t.id));
  const added: Timer[] = step.timers
    .map((t, i) => ({
      id: `${run.current}:${i}`,
      stepIndex: run.current,
      label: t.label,
      startedAt: now,
      endsAt: now + t.seconds * 1000,
      warned: t.seconds * 1000 <= WARN_BEFORE_MS,
      done: false,
    }))
    .filter((t) => !running.has(t.id));
  return same({ ...run, timers: [...run.timers, ...added] });
}

export function addNote(run: Run, text: string, now: number): Result {
  const clean = text.trim();
  if (run.endedAt !== null || clean.length === 0) return same(run);
  const note: Note = {
    id: `n${run.notes.length + 1}-${now}`,
    stepIndex: run.current,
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
