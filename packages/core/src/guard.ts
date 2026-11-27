// The number guard. A model drafts the steps; this file decides what may reach the lens.
// Rule: every quantity and every bare number shown in a step must appear in the protocol sentence
// the step quotes. "1.0 mL" equals "1 mL" and "ten" equals "10"; any other number blocks the step
// until a person edits it.

import {
  durationSeconds,
  extractNumbers,
  extractQuantities,
  numberKey,
  type Quantity,
  sameQuantity,
  wordsToDigits,
} from "./quantities";

export type DraftStep = {
  /** Short instruction shown on the lens. */
  text: string;
  /** Sentence or sentences copied from the protocol that this step comes from. */
  source: string;
};

export type IssueCode =
  | "source_not_found"
  | "number_not_in_source"
  | "unit_mismatch"
  | "bare_number_not_in_source"
  | "dropped_quantity"
  | "dropped_number"
  | "out_of_range";

export type Issue = { code: IssueCode; message: string; raw?: string };

export type StepStatus = "ok" | "flagged" | "blocked";

export type GuardedStep = DraftStep & {
  index: number;
  status: StepStatus;
  quantities: Quantity[];
  /** Timers come from verified durations only, never from model output. */
  timers: { label: string; seconds: number }[];
  issues: Issue[];
};

const BLOCKING: ReadonlySet<IssueCode> = new Set([
  "source_not_found",
  "number_not_in_source",
  "unit_mismatch",
  "bare_number_not_in_source",
]);

/** Blocking issues stop the run; the others need a person's tick in review. */
export function isBlocking(code: IssueCode): boolean {
  return BLOCKING.has(code);
}

export function normalizeSpace(text: string): string {
  return text
    .replace(/[‐-―−]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The form used to find a quoted source in the protocol. Models retype curly quotes, the micro
 * sign (µ, μ, u) and dashes, so both sides are compared after folding those.
 */
function matchForm(text: string): string {
  return normalizeSpace(text)
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/μ/g, "µ")
    .replace(/(\d\s?)u(?=[LlgM]\b)/g, "$1µ")
    .toLowerCase();
}

/** "3. Add" and "Step 3:" number the list; they are not part of the instruction. */
function withoutListNumbers(text: string): string {
  return text.replace(/(^|\s)(?:step\s+)?\d+[.):]\s+(?=[A-Z])/gi, "$1");
}

type Range = { min: number; max: number; base: string };

// Plausible bench ranges in a base unit. Out-of-range values are flagged, not blocked: the
// source may really say it, and the scientist confirms.
const RANGES: Record<string, (q: Quantity) => { value: number; range: Range } | null> = {
  duration: (q) => scaled(q, { s: 1, min: 60, h: 3600, day: 86_400 }, { min: 1, max: 7 * 86_400, base: "s" }),
  volume: (q) => scaled(q, { nL: 1e-3, µL: 1, mL: 1e3, L: 1e6 }, { min: 0.01, max: 5e6, base: "µL" }),
  temperature: (q) => (q.unit === "°C" ? scaled(q, { "°C": 1 }, { min: -196, max: 121, base: "°C" }) : null),
  speed: (q) => scaled(q, { rpm: 1 }, { min: 1, max: 100_000, base: "rpm" }),
  force: (q) => scaled(q, { "×g": 1 }, { min: 1, max: 1_000_000, base: "×g" }),
};

function scaled(q: Quantity, factors: Record<string, number>, range: Range) {
  const factor = factors[q.unit];
  if (factor === undefined) return null;
  const ends = q.value.split("-").map(Number.parseFloat);
  const value = Math.max(...ends) * factor;
  return Number.isFinite(value) ? { value, range } : null;
}

function rangeIssue(q: Quantity): Issue | null {
  if (q.kind === "concentration" && q.unit === "%") {
    const v = Math.max(...q.value.split("-").map(Number.parseFloat));
    return v > 100 ? { code: "out_of_range", message: `${q.raw} is above 100%.`, raw: q.raw } : null;
  }
  const check = RANGES[q.kind]?.(q);
  if (!check) return null;
  const { value, range } = check;
  if (value >= range.min && value <= range.max) return null;
  return {
    code: "out_of_range",
    message: `${q.raw} is outside the usual bench range. Confirm it.`,
    raw: q.raw,
  };
}

/** Numbers outside the quantities already read from the text. */
function bareNumbers(text: string, quantities: Quantity[]): string[] {
  return extractNumbers(quantities.reduce((t, q) => t.replace(q.raw, " "), text));
}

export function guardStep(draft: DraftStep, protocol: string, index: number): GuardedStep {
  const issues: Issue[] = [];
  const source = wordsToDigits(normalizeSpace(draft.source));
  const text = wordsToDigits(normalizeSpace(draft.text));

  if (source.length === 0 || !matchForm(protocol).includes(matchForm(draft.source))) {
    issues.push({
      code: "source_not_found",
      message: "The quoted source is not in the protocol text.",
    });
  }

  const shown = extractQuantities(text);
  const inSource = extractQuantities(source);

  for (const q of shown) {
    if (inSource.some((s) => sameQuantity(s, q))) continue;
    const sameNumber = inSource.find((s) => numberKey(s.value) === numberKey(q.value) && s.kind === q.kind);
    issues.push(
      sameNumber
        ? {
            code: "unit_mismatch",
            message: `Step says ${q.raw}, protocol says ${sameNumber.raw}.`,
            raw: q.raw,
          }
        : { code: "number_not_in_source", message: `${q.raw} is not in the protocol.`, raw: q.raw },
    );
  }

  // Numbers outside quantities ("repeat 3 times", "tube 2") must also be in the source.
  const bare = bareNumbers(text, shown);
  const sourceNumbers = new Set(extractNumbers(source).map(numberKey));
  for (const n of bare) {
    if (!sourceNumbers.has(numberKey(n))) {
      issues.push({ code: "bare_number_not_in_source", message: `${n} is not in the protocol.`, raw: n });
    }
  }

  for (const s of inSource) {
    if (!shown.some((q) => sameQuantity(q, s))) {
      issues.push({
        code: "dropped_quantity",
        message: `Protocol gives ${s.raw}; the step leaves it out.`,
        raw: s.raw,
      });
    }
  }

  // A count the source gives ("invert 6 times") and the step leaves out is flagged like a quantity.
  const stepNumbers = new Set(extractNumbers(text).map(numberKey));
  for (const n of new Set(bareNumbers(withoutListNumbers(source), inSource))) {
    if (!stepNumbers.has(numberKey(n))) {
      issues.push({
        code: "dropped_number",
        message: `Protocol gives ${n} here; the step leaves it out.`,
        raw: n,
      });
    }
  }

  for (const q of shown) {
    const issue = rangeIssue(q);
    if (issue) issues.push(issue);
  }

  const blocked = issues.some((i) => BLOCKING.has(i.code));
  const verified = blocked ? [] : shown;
  const timers = verified.flatMap((q) => {
    const seconds = durationSeconds(q);
    return seconds === null ? [] : [{ label: q.raw, seconds }];
  });

  return {
    text: draft.text,
    source: draft.source,
    index,
    status: blocked ? "blocked" : issues.length > 0 ? "flagged" : "ok",
    quantities: shown,
    timers,
    issues,
  };
}

export function guardProtocol(drafts: DraftStep[], protocol: string): GuardedStep[] {
  return drafts.map((d, i) => guardStep(d, protocol, i));
}

/** A run can start only when no step is blocked. Flagged steps need a person's confirmation. */
export function canStart(steps: GuardedStep[]): boolean {
  return steps.length > 0 && steps.every((s) => s.status !== "blocked");
}
