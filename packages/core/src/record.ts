// The run record as people read it: which notes belong to which step visit, and a plain-text copy
// of the whole record for when the Notion log cannot be saved (no server, offline, daily cap).

import { formatClock, type Note, type Run, type StepVisit } from "./runner";

/** What a record is written from: the run's timeline and its approved step texts. */
export type RunRecord = Pick<Run, "protocolTitle" | "startedAt" | "endedAt" | "visits" | "notes"> & {
  steps: readonly { text: string; source: string }[];
};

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
    `Started ${utc(run.startedAt)}. Total time ${total}. ${run.notes.length} deviation notes.`,
    "",
    "Steps as run:",
  ];
  for (const visit of run.visits) {
    const step = run.steps[visit.stepIndex];
    const spent = visit.leftAt === null ? "" : ` (${formatClock(visit.leftAt - visit.enteredAt)})`;
    lines.push(`${utc(visit.enteredAt)}  Step ${visit.stepIndex + 1}${spent}: ${step?.text ?? ""}`);
    for (const note of notesForVisit(run, visit)) lines.push(`    Note: ${note.text}`);
  }
  lines.push("", "Approved protocol:");
  run.steps.forEach((s, i) => {
    lines.push(`${i + 1}. ${s.text}  (source: ${s.source})`);
  });
  return lines.join("\n");
}
