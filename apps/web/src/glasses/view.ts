// What the 576×288 lens shows for a run at a moment in time. Pure, so the phone preview, the
// glasses renderer and the tests all read the same three lines.

import { activeTimers, formatClock, type Run } from "@app/core/runner";

export type LensView = { header: string; body: string; footer: string };

/**
 * The G2 font has no glyph for U+00B5 (micro sign), so "250 µL" would show as "250  L" and read as
 * litres. It does have U+03BC (Greek mu), which looks the same. Checked on evenhub-simulator 0.9.5.
 * The guard runs on the protocol text before this; only what is drawn changes.
 */
export function lensText(text: string): string {
  return text.replaceAll("\u00B5", "\u03BC");
}

function forLens(view: LensView): LensView {
  return { header: lensText(view.header), body: lensText(view.body), footer: lensText(view.footer) };
}

/** How long a finished timer stays on the lens. */
const DONE_VISIBLE_MS = 30_000;

/** What the lens shows while the protocol is still being set up on the phone. */
export function idleView(phase: "setup" | "review", title?: string): LensView {
  if (phase === "review") {
    return forLens({
      header: `REVIEW  ${title ?? "Protocol"}`,
      body: "Check the steps on your phone.\nThe run starts here once you approve.",
      footer: "Every number is checked against the protocol",
    });
  }
  return {
    header: "GLOVOLOGY",
    body: "Load a protocol on your phone.\nSteps, timers and notes appear here, hands-free.",
    footer: "Waiting for a protocol",
  };
}

export type LensMode = "step" | "source" | "listening" | "hidden";

export function lensView(run: Run, now: number, mode: LensMode = "step"): LensView {
  return forLens(rawLensView(run, now, mode));
}

function rawLensView(run: Run, now: number, mode: LensMode): LensView {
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
  // Head down at the bench: clear the view, keep only running timers.
  if (mode === "hidden") {
    const timers = activeTimers(run).map((t) => `${t.label} ${formatClock(t.endsAt - now)}`);
    return { header: "", body: "", footer: timers.slice(0, 3).join("  ·  ") };
  }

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
