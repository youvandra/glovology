// What the 576×288 lens shows for a run at a moment in time. Pure, so the phone preview, the
// glasses renderer and the tests all read the same three lines.

import {
  activeTimers,
  formatClock,
  itemsAt,
  itemsLeft,
  marksDone,
  type Run,
  stepScale,
  timerDue,
} from "@app/core/runner";
import { type MixLine, mixFactor, mixLines, wellName } from "@app/core/scale";
import type { Plate } from "./plate";

export type LensView = {
  header: string;
  body: string;
  /** Dim line under the step: what comes next, so the scientist can reach for it. */
  next: string;
  footer: string;
  /** Tube or well map beside the step, on "each tube" steps only. */
  plate?: Plate;
};

/** The next step is a preview, so it gets one short line. */
const NEXT_MAX_CHARS = 60;

/**
 * The G2 font has no glyph for U+00B5 (micro sign), so "250 µL" would show as "250  L" and read as
 * litres. It does have U+03BC (Greek mu), which looks the same. Checked on evenhub-simulator 0.9.5.
 * The guard runs on the protocol text before this; only what is drawn changes.
 */
export function lensText(text: string): string {
  return text.replaceAll("\u00B5", "\u03BC");
}

function forLens(view: LensView): LensView {
  return {
    ...view,
    header: lensText(view.header),
    body: lensText(view.body),
    next: lensText(view.next),
    footer: lensText(view.footer),
  };
}

/** How long a finished timer stays on the lens. */
const DONE_VISIBLE_MS = 30_000;

/** What the lens shows while the protocol is still being set up on the phone. */
export function idleView(phase: "setup" | "review", title?: string): LensView {
  if (phase === "review") {
    return forLens({
      header: `REVIEW  ${title ?? "Protocol"}`,
      body: "Check the steps on your phone.\nThe run starts here once you approve.",
      next: "",
      footer: "Every number is checked against the protocol",
    });
  }
  return {
    header: "GLOVOLOGY",
    body: "Load a protocol on your phone.\nSteps, timers and notes appear here, hands-free.",
    next: "",
    footer: "Waiting for a protocol",
  };
}

/** Where the ended run's log stands, so the lens says the truth about it. */
export type SaveState = "saved" | "saving" | "unsaved";

const SAVE_FOOTER: Record<SaveState, string> = {
  saved: "Saved to Notion",
  saving: "Saving to Notion",
  unsaved: "Log not saved yet. Check your phone",
};

export function lensView(run: Run, now: number, save: SaveState = "unsaved"): LensView {
  return forLens(rawLensView(run, now, save));
}

function rawLensView(run: Run, now: number, save: SaveState): LensView {
  const total = run.steps.length;
  const step = run.steps[run.current];

  if (run.endedAt !== null) {
    return {
      header: `DONE  ${run.protocolTitle}`,
      body: `Run complete in ${formatClock(run.endedAt - run.startedAt)}.\n${run.notes.length} ${run.notes.length === 1 ? "note" : "notes"} recorded.`,
      next: "",
      footer: SAVE_FOOTER[save],
    };
  }

  const checklist = checklistFor(run);
  const header = `STEP ${run.current + 1}/${total}${checklist?.tag ?? ""}  ${run.protocolTitle}`;
  if (!step) return { header, body: "", next: "", footer: "" };

  const lastNote = run.notes.at(-1);
  const undoOpen = lastNote && now <= lastNote.undoUntil && lastNote.stepIndex === run.current;

  const stepBody = checklist?.body ?? step.text;
  let body = stepBody;
  let upcoming = checklist?.next ?? nextLine(run);
  if (undoOpen) {
    const left = Math.ceil((lastNote.undoUntil - now) / 1000);
    body = `${stepBody}\nNoted: ${lastNote.text}`;
    upcoming = `Double-tap to undo (${left}s)`;
  }

  const view: LensView = { header, body, next: upcoming, footer: footerFor(run, now, checklist) };
  return checklist?.plate ? { ...view, plate: checklist.plate } : view;
}

type Checklist = { tag: string; body?: string; next: string; hint: string; plate?: Plate };

/**
 * A step checked off item by item. "each": one tap per tube, boxes show the gap before it is made.
 * "mix": the lens walks the master mix one reagent at a time with the batch total, computed from
 * the checked per-sample volume.
 */
function checklistFor(run: Run): Checklist | null {
  const scale = stepScale(run, run.current);
  const total = itemsAt(run, run.current);
  if (total === 0) return null;
  const done = marksDone(run, run.current);
  const at = Math.min(done + 1, total);
  if (scale === "each") {
    const well = wellName(done, total);
    const item = well ? `well ${well}` : `tube ${done + 1}`;
    return {
      tag: well && done < total ? `  WELL ${well} ${at}/${total}` : `  TUBE ${at}/${total}`,
      next: `${done}/${total} done${done < total ? `  ·  now ${item}` : ""}`,
      hint: done < total ? `Tap: ${item} done  ·  Double-tap: undo` : `All ${total} tubes done  ·  Tap: next`,
      plate: { total, done },
    };
  }
  const step = run.steps[run.current];
  const lines = step ? mixLines(step, "mix", run.samples) : [];
  const factor = mixFactor(run.samples);
  const head = `MIX x${factor} (${run.samples} + ${factor - run.samples} spare)`;
  const now = lines[done];
  const after = lines[done + 1];
  return {
    tag: `  REAGENT ${at}/${total}`,
    body: now ? `${head}\n${reagentText(now)}` : `${head}\nAll ${total} reagents added. Mix and spin down.`,
    next: `${boxLine(done, total)}${after ? `  Next: ${reagentText(after)}` : ""}`,
    hint: now ? `Tap: ${now.reagent || "reagent"} added  ·  Double-tap: undo` : "Tap: next",
  };
}

function reagentText(line: MixLine): string {
  return `${line.total} ${line.unit}${line.reagent ? ` ${line.reagent}` : ""}`;
}

/** Items as a row of boxes, done ones filled. */
function boxLine(done: number, total: number): string {
  const shown = Math.min(total, 24);
  const filled = Math.min(done, shown);
  const boxes = "■".repeat(filled) + "□".repeat(shown - filled);
  const more = total > shown ? ` +${total - shown}` : "";
  return `${boxes}${more}  ${done}/${total}`;
}

function nextLine(run: Run): string {
  const after = run.steps[run.current + 1];
  if (!after) return "";
  const reagents = stepScale(run, run.current + 1) === "mix" ? itemsAt(run, run.current + 1) : 0;
  const line =
    reagents > 0
      ? `Next: master mix x${mixFactor(run.samples)}, ${reagents} reagents`
      : `Next: ${after.text}`;
  return line.length > NEXT_MAX_CHARS ? `${line.slice(0, NEXT_MAX_CHARS - 1)}…` : line;
}

function footerFor(run: Run, now: number, checklist: Checklist | null): string {
  const running = activeTimers(run).map((t) => `${t.label} ${formatClock(t.endsAt - now)}`);
  const justDone = run.timers
    .filter((t) => t.done && now - t.endsAt < DONE_VISIBLE_MS)
    .map((t) => `${t.label} DONE`);
  const parts = [...justDone, ...running];
  // A timer the next tap starts says so, even while other timers run.
  const due = itemsLeft(run) > 0 ? undefined : dueLabel(run);
  if (due) return [`Tap: start ${due}`, ...parts].slice(0, 3).join("  ·  ");
  if (parts.length > 0) return parts.slice(0, 3).join("  ·  ");
  if (checklist) return checklist.hint;
  return run.current < run.steps.length - 1 ? "Tap: next  ·  Hold: voice note" : "Tap menu to end run";
}

/** The timer label the next tap starts, if any. */
function dueLabel(run: Run): string | undefined {
  return timerDue(run) ? run.steps[run.current]?.timers.map((t) => t.label).join(" + ") : undefined;
}
