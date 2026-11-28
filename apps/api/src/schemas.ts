// Shapes the public routes accept. Anything outside them is refused before it reaches Notion or
// Telegram, with caps sized well above a real bench run.

import { hasLink, isTimerLabel } from "@app/core/alert";
import { MAX_SAMPLES } from "@app/core/scale";
import { z } from "zod";

const MAX_STEPS = 200;
const MAX_VISITS = 2_000;
const MAX_NOTES = 500;
const MAX_TEXT = 2_000;
/** Tubes at an "each" step, or reagents in a mix. */
const MAX_ITEMS = MAX_SAMPLES;

const time = z.number().int().nonnegative();
const line = (max: number) => z.string().max(max);
const noLink = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((s) => !hasLink(s), "Links and mentions are not allowed in an alert.");

export const timerAlertSchema = z.object({
  kind: z.enum(["warning", "done"]),
  runTitle: noLink(120),
  stepNumber: z.number().int().min(1).max(MAX_STEPS),
  stepText: noLink(300),
  timerLabel: z
    .string()
    .trim()
    .max(40)
    .refine(isTimerLabel, "The timer label must be a single duration such as 10 min."),
});

/** A timer the server holds: the alert fields plus which run and runner timer it belongs to. */
export const heldTimerSchema = timerAlertSchema.omit({ kind: true }).extend({
  runId: z.string().regex(/^[A-Za-z0-9-]{8,100}$/, "That run id is not valid."),
  timerKey: z.string().regex(/^\d{1,3}:\d{1,2}(:\d{1,4})?$/, "That timer id is not valid."),
});

// A step carries only how it repeats; master-mix totals are recomputed on the server.
const stepSchema = z.object({
  text: line(MAX_TEXT),
  source: line(MAX_TEXT * 4),
  scale: z.enum(["once", "mix", "each"]).optional(),
});

export const runSchema = z
  .object({
    id: line(100),
    protocolTitle: line(200),
    steps: z.array(stepSchema).min(1).max(MAX_STEPS),
    samples: z.number().int().min(1).max(MAX_SAMPLES).default(1),
    current: z.number().int().nonnegative(),
    startedAt: time,
    endedAt: time.nullable(),
    visits: z
      .array(
        z.object({ stepIndex: z.number().int().nonnegative(), enteredAt: time, leftAt: time.nullable() }),
      )
      .max(MAX_VISITS),
    notes: z
      .array(
        z.object({
          id: line(100),
          stepIndex: z.number().int().nonnegative(),
          text: line(MAX_TEXT),
          at: time,
          undoUntil: time,
        }),
      )
      .max(MAX_NOTES),
    // Tubes or reagents checked off; a mix has at most one mark per quantity in its step text.
    marks: z
      .array(
        z.object({
          stepIndex: z.number().int().nonnegative(),
          item: z.number().int().min(1).max(MAX_ITEMS),
          at: time,
        }),
      )
      .max(MAX_ITEMS * MAX_STEPS)
      .default([]),
  })
  .refine(
    (r) =>
      r.visits.every((v) => v.stepIndex < r.steps.length) &&
      r.notes.every((n) => n.stepIndex < r.steps.length) &&
      r.marks.every((m) => m.stepIndex < r.steps.length),
    "A visit, note or mark points at a step the run does not have.",
  );

/** The parts of a run the log writer reads. */
export type RunLogInput = z.infer<typeof runSchema>;

/** First issue as one sentence, for the 400 answer. */
export function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "That request is not valid.";
  return issue.code === "custom" ? issue.message : `Field ${issue.path.join(".") || "body"} is not valid.`;
}
