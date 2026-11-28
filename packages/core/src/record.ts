// The run record as people read it: which notes belong to which step visit, and a plain-text copy
// of the whole record for when the Notion log cannot be saved (no server, offline, daily cap).

import { guardStep } from "./guard";
import { formatClock, type Mark, type Note, type Run, type StepVisit } from "./runner";
import { mixLines, mixLineText, type StepScale, wellName } from "./scale";

/** What a record is written from: the run's timeline and its approved step texts. */
export type RunRecord = Pick<Run, "protocolTitle" | "startedAt" | "endedAt" | "visits" | "notes"> & {
  steps: readonly { text: string; source: string; scale?: StepScale }[];
  samples?: number;
  marks?: readonly Mark[];
  /** Timers a teammate took from Telegram; added by the server from its own record. */
  takes?: readonly TimerTake[];
};

export type TimerTake = { stepIndex: number; label: string; name: string; at: number };

/**
 * "10 min timer taken by Rina P. (12:04:10 UTC)" lines for this visit. A take belongs to the
 * latest visit of its step that began before the button was pressed.
 */
export function takesForVisit(run: Pick<RunRecord, "takes" | "visits">, visit: StepVisit): string[] {
  return (run.takes ?? [])
    .filter((t) => {
      const owner = run.visits.filter((v) => v.stepIndex === t.stepIndex && v.enteredAt <= t.at).at(-1);
      return owner === visit;
    })
    .map((t) => `${t.label} timer taken by ${t.name} (${clock(t.at)} UTC)`);
}

/** Items checked off while this visit was open. */
export function marksForVisit(run: Pick<RunRecord, "marks">, visit: StepVisit): Mark[] {
  return (run.marks ?? []).filter(
    (t) =>
      t.stepIndex === visit.stepIndex &&
      t.at >= visit.enteredAt &&
      (visit.leftAt === null || t.at <= visit.leftAt),
  );
}

/**
 * "Tubes 1-8 (12:01:02 to 12:03:40 UTC)" for a visit, "Wells A1-B12 (...)" past 12 samples, or ""
 * if nothing was checked off.
 */
export function markSummary(marks: readonly Mark[], scale: StepScale | undefined, samples = 1): string {
  const first = marks[0];
  const last = marks.at(-1);
  if (!first || !last) return "";
  const wells = scale === "each" && wellName(0, samples) !== null;
  const noun = scale === "mix" ? "Reagent" : wells ? "Well" : "Tube";
  const name = (item: number) => (wells ? (wellName(item - 1, samples) ?? String(item)) : String(item));
  const span =
    first === last ? `${noun} ${name(first.item)}` : `${noun}s ${name(first.item)}-${name(last.item)}`;
  return `${span} (${clock(first.at)} to ${clock(last.at)} UTC)`;
}

function clock(ms: number): string {
  return new Date(ms).toISOString().slice(11, 19);
}

/**
 * How the step repeats, recomputed from the step's own checked text: the record never takes a
 * total from the phone. "" for a step that runs once.
 */
export function scaleText(step: RunRecord["steps"][number], samples: number, index: number): string {
  if (samples < 2 || !step.scale || step.scale === "once") return "";
  if (step.scale === "each") return `each of ${samples} tubes`;
  const lines = mixLines(guardStep(step, step.source, index), "mix", samples);
  return lines.length > 0 ? `master mix: ${lines.map(mixLineText).join("; ")}` : "";
}

/** "8 samples. " or "" for a run as written. */
export function samplesText(run: Pick<RunRecord, "samples">): string {
  return (run.samples ?? 1) > 1 ? `${run.samples} samples. ` : "";
}

/** Notes spoken while this visit was open, in the order they were taken. */
export function notesForVisit(run: Pick<Run, "notes">, visit: StepVisit): Note[] {
  return run.notes.filter(
    (n) =>
      n.stepIndex === visit.stepIndex &&
      n.at >= visit.enteredAt &&
      (visit.leftAt === null || n.at <= visit.leftAt),
  );
}

function utc(ms: number): string {
  return `${new Date(ms).toISOString().replace("T", " ").slice(0, 19)} UTC`;
}

/** The full record as plain text, ready to paste into a notebook or a message. */
export function runRecordText(run: RunRecord): string {
  const total = run.endedAt === null ? "in progress" : formatClock(run.endedAt - run.startedAt);
  const lines = [
    run.protocolTitle,
    `Started ${utc(run.startedAt)}. ${samplesText(run)}Total time ${total}. ${run.notes.length} deviation notes.`,
    "",
    "Steps as run:",
  ];
  for (const visit of run.visits) {
    const step = run.steps[visit.stepIndex];
    const spent = visit.leftAt === null ? "" : ` (${formatClock(visit.leftAt - visit.enteredAt)})`;
    lines.push(`${utc(visit.enteredAt)}  Step ${visit.stepIndex + 1}${spent}: ${step?.text ?? ""}`);
    const marks = markSummary(marksForVisit(run, visit), step?.scale, run.samples ?? 1);
    if (marks) lines.push(`    ${marks}`);
    for (const take of takesForVisit(run, visit)) lines.push(`    ${take}`);
    for (const note of notesForVisit(run, visit)) lines.push(`    Note: ${note.text}`);
  }
  lines.push("", "Approved protocol:");
  run.steps.forEach((s, i) => {
    const scale = scaleText(s, run.samples ?? 1, i);
    lines.push(`${i + 1}. ${s.text}${scale ? `  [${scale}]` : ""}  (source: ${s.source})`);
  });
  return lines.join("\n");
}
