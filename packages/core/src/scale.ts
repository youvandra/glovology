// Scaling a protocol to N samples. The protocol gives volumes for one sample; a master mix needs
// each of them times N plus a spare. These numbers come from the app, never from the model: every
// total is computed here from a quantity the guard already checked against the source, and is
// recomputed wherever it is shown or logged, so nothing derived is ever stored or trusted.

import type { GuardedStep } from "./guard";
import { normalizeSpace } from "./guard";
import { type Quantity, rangeEnds, wordsToDigits } from "./quantities";

/** How a step is repeated across samples, as the scientist marks it in review. */
export type StepScale = "once" | "mix" | "each";

export const MAX_SAMPLES = 96;

export type MixLine = {
  /** The checked per-sample quantity from the step, as written. */
  from: Quantity;
  factor: number;
  /** Total as a plain decimal string in the quantity's own unit. */
  total: string;
  unit: string;
  /** Words after the quantity in the step ("lysis buffer"), for display only; may be "". */
  reagent: string;
};

/**
 * Reactions to prepare for N samples: N plus at least one spare, and at least 10% over for large
 * batches (Eppendorf and Integra recommend about 10% overage for pipetting loss).
 */
export function mixFactor(samples: number): number {
  if (!Number.isInteger(samples) || samples < 1) return 1;
  return samples + Math.max(1, Math.ceil(samples / 10));
}

/** Exact decimal multiply: "0.5" x 11 = "5.5", with no floating-point tail. */
export function multiplyDecimal(value: string, factor: number): string | null {
  if (!/^\d+(?:\.\d+)?$/.test(value) || !Number.isInteger(factor) || factor < 0) return null;
  const [whole = "0", frac = ""] = value.split(".");
  const scaled = BigInt(whole + frac) * BigInt(factor);
  if (frac.length === 0) return scaled.toString();
  const digits = scaled.toString().padStart(frac.length + 1, "0");
  const head = digits.slice(0, -frac.length);
  const tail = digits.slice(-frac.length).replace(/0+$/, "");
  return tail ? `${head}.${tail}` : head;
}

const SCALES_WITH_SAMPLES: ReadonlySet<Quantity["kind"]> = new Set(["volume", "mass"]);

/** Quantities that a master mix multiplies: single volumes and masses. Ranges are left alone. */
export function scalableQuantities(step: Pick<GuardedStep, "quantities">): Quantity[] {
  return step.quantities.filter((q) => SCALES_WITH_SAMPLES.has(q.kind) && rangeEnds(q.value).length === 1);
}

/** Master-mix totals for a step, or none if the step is not a mix or not checked. */
export function mixLines(
  step: Pick<GuardedStep, "status" | "quantities" | "text">,
  scale: StepScale,
  samples: number,
): MixLine[] {
  if (scale !== "mix" || step.status === "blocked" || samples < 2) return [];
  const factor = mixFactor(samples);
  // Quantities were read from this form of the text ("ten µL" as "10 µL"), so their raw slices are found in it.
  const text = wordsToDigits(normalizeSpace(step.text));
  let cursor = 0;
  return scalableQuantities(step).flatMap((from) => {
    const total = multiplyDecimal(from.value, factor);
    const at = text.indexOf(from.raw, cursor);
    if (at >= 0) cursor = at + from.raw.length;
    const reagent = at >= 0 ? reagentAfter(text.slice(cursor)) : "";
    return total === null ? [] : [{ from, factor, total, unit: from.unit, reagent }];
  });
}

const REAGENT_MAX = 24;

/** "10 µL 5x reaction buffer, 1 µL ..." gives "5x reaction buffer". */
function reagentAfter(rest: string): string {
  const words = rest
    .replace(/^\s*(?:of\s+)?/i, "")
    .split(/[,;.()]|\s(?:and|then|to|into|in|with)\s/i)[0]
    ?.trim();
  if (!words) return "";
  return words.length > REAGENT_MAX ? `${words.slice(0, REAGENT_MAX - 1)}…` : words;
}

/** "250 µL x 11 = 2750 µL" */
export function mixLineText(line: MixLine): string {
  return `${line.from.value} ${line.unit} x ${line.factor} = ${line.total} ${line.unit}`;
}

const EACH =
  /\b(?:each|every|per)\s+(?:[A-Za-z0-9-]+\s+)?(?:tube|sample|well|reaction|column|plate|vial)s?\b|\bto\s+all\s+(?:tubes|samples|wells)\b/i;
// Making the mix, as opposed to pipetting it out ("48 µL master mix into each tube").
const MIX = /\b(?:make|prepare|set\s+up|assemble)\b[^.]*\bmaster\s?mix\b/i;

/**
 * A first guess for review, from the protocol's own words. The scientist can change it; nothing
 * scales until they approve the run.
 */
export function suggestScale(step: Pick<GuardedStep, "text" | "source" | "quantities">): StepScale {
  const words = `${step.text} ${step.source}`;
  if (MIX.test(words) && scalableQuantities(step).length > 0) return "mix";
  if (EACH.test(words)) return "each";
  return "once";
}

/** Clamps a typed sample count to 1..MAX_SAMPLES. */
export function clampSamples(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_SAMPLES, Math.max(1, Math.floor(value)));
}

/** A 96-well plate is 8 rows of 12; batches lay out in rows of up to 12 the same way. */
export const PLATE_COLS = 12;
const PLATE_ROWS = "ABCDEFGH";

/**
 * Well name in plate order (A1 to H12, row by row) for the item at `index` (0-based), once a batch
 * is too big to count by eye. null for 12 samples or fewer, where "tube 5" is clear enough.
 */
export function wellName(index: number, samples: number): string | null {
  if (samples <= PLATE_COLS) return null;
  const row = PLATE_ROWS[Math.floor(index / PLATE_COLS)];
  return row ? `${row}${(index % PLATE_COLS) + 1}` : null;
}
