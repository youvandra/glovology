// What the 576×288 lens shows for a run at a moment in time. Pure, so the phone preview, the
// glasses renderer and the tests all read the same three lines.

import { activeTimers, formatClock, type Run } from "@app/core/runner";

export type LensView = { header: string; body: string; footer: string };

/** How long a finished timer stays on the lens. */
const DONE_VISIBLE_MS = 30_000;

export type LensMode = "step" | "source" | "listening";

export function lensView(run: Run, now: number, mode: LensMode = "step"): LensView {
  const total = run.steps.length;
  const step = run.steps[run.current];

  if (run.endedAt !== null) {
    return {
      header: `DONE  ${run.protocolTitle}`,
      body: `Run complete in ${formatClock(run.endedAt - run.startedAt)}.\n${run.notes.length} notes recorded.`,
      footer: "Log is on your phone",
    };
  }

  const header = `STEP ${run.current + 1}/${total}  ${run.protocolTitle}`;
  if (!step) return { header, body: "", footer: "" };

  const lastNote = run.notes.at(-1);
  const undoOpen = lastNote && now <= lastNote.undoUntil && lastNote.stepIndex === run.current;

  let body = step.text;
  if (mode === "source") body = `Protocol says:\n${step.source}`;
  if (mode === "listening") body = "Listening… release to save the note";
  else if (undoOpen) {
    const left = Math.ceil((lastNote.undoUntil - now) / 1000);
    body = `${step.text}\n\nNoted: ${lastNote.text}\nDouble-tap to undo (${left}s)`;
  }

  return { header, body, footer: footerFor(run, now) };
}

function footerFor(run: Run, now: number): string {
  const running = activeTimers(run).map((t) => `${t.label} ${formatClock(t.endsAt - now)}`);
  const justDone = run.timers
    .filter((t) => t.done && now - t.endsAt < DONE_VISIBLE_MS)
    .map((t) => `${t.label} DONE`);
  const parts = [...justDone, ...running];
  if (parts.length > 0) return parts.slice(0, 3).join("  ·  ");
  const step = run.steps[run.current];
  const first = step?.timers[0];
  if (first) return `Swipe down to start ${first.label}`;
  return run.current < run.steps.length - 1 ? "Tap: next  ·  Hold: note" : "Tap menu to end run";
}
