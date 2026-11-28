// Offline eval of the number guard on the 20 OpenWetWare protocols in eval/protocols/.
// No model and no network: the line splitter drafts the steps, then every step with a quantity is
// corrupted the ways a model gets numbers wrong, and the guard has to stop each one.
// Run: npx tsx scripts/eval.ts

import { readdir, readFile, writeFile } from "node:fs/promises";
import { type DraftStep, type GuardedStep, guardProtocol } from "@app/core/guard";
import { splitProtocol } from "@app/core/parse";
import { extractNumbers, extractQuantities, type Quantity, rangeEnds } from "@app/core/quantities";

const DIR = new URL("../eval/protocols/", import.meta.url);
const OUT = new URL("../eval/", import.meta.url);

/** Wrong numbers: each must end blocked. */
type Harmful = "changed_value" | "swapped_unit" | "invented_number";
/** Dropped quantity: must not pass silently as ok. */
type Dropped = "dropped_quantity";
/** Same meaning written another way: must not be blocked. */
type Equivalent = "same_value_rewritten";
type Kind = Harmful | Dropped | Equivalent;

const SWAP: Record<string, string> = {
  nL: "µL",
  µL: "mL",
  mL: "µL",
  L: "mL",
  s: "min",
  min: "s",
  h: "min",
  day: "h",
  "°C": "°F",
  "°F": "°C",
  rpm: "x g",
  "×g": "rpm",
  ng: "µg",
  µg: "mg",
  mg: "g",
  g: "mg",
  nM: "µM",
  µM: "mM",
  mM: "M",
  M: "mM",
  "%": "mM",
  "×": "%",
};

const DISPLAY: Record<string, string> = { "×g": "x g", "×": "x" };

type Case = { file: string; step: number; kind: Kind; before: string; after: string; status: string };

function splitValue(q: Quantity): { lo: string; hi?: string } {
  const [lo = "", hi] = rangeEnds(q.value);
  return { lo, hi };
}

/** A number for this quantity that the source does not contain, so the change is a real error. */
function freshNumber(base: number, source: string): string {
  const present = new Set(extractNumbers(source).map((n) => Number.parseFloat(n.replace(",", ""))));
  for (const factor of [2, 3, 5, 7, 11, 13]) {
    const candidate = base === 0 ? factor : base * factor;
    if (!present.has(candidate)) return String(Number(candidate.toFixed(3)));
  }
  return "9999";
}

function replaceAt(text: string, q: Quantity, by: string): string {
  return text.slice(0, q.start) + by + text.slice(q.start + q.raw.length);
}

function mutations(draft: DraftStep): { kind: Kind; text: string }[] {
  const q = extractQuantities(draft.text)[0];
  if (!q) return [];
  const { lo, hi } = splitValue(q);
  const unit = DISPLAY[q.unit] ?? q.unit;
  const range = hi === undefined ? "" : `-${hi}`;
  const out: { kind: Kind; text: string }[] = [];

  const changed = freshNumber(Number.parseFloat(lo), draft.source);
  out.push({ kind: "changed_value", text: replaceAt(draft.text, q, `${changed}${range} ${unit}`) });

  const swapped = SWAP[q.unit];
  if (swapped) out.push({ kind: "swapped_unit", text: replaceAt(draft.text, q, `${lo}${range} ${swapped}`) });

  const invented = freshNumber(17, draft.source);
  out.push({ kind: "invented_number", text: `${draft.text} Wait ${invented} min.` });

  const dropped = replaceAt(draft.text, q, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (dropped !== "") out.push({ kind: "dropped_quantity", text: dropped });

  // "5 min" -> "5.0 min": the value and unit are unchanged, so the guard must let it through.
  const same = hi === undefined && !lo.includes(".") ? `${lo}.0 ${unit}` : `${lo}${range} ${unit}`;
  out.push({ kind: "same_value_rewritten", text: replaceAt(draft.text, q, same) });
  return out;
}

const HARMFUL: ReadonlySet<Kind> = new Set(["changed_value", "swapped_unit", "invented_number"]);

function failed(kind: Kind, status: string): boolean {
  if (HARMFUL.has(kind)) return status !== "blocked";
  if (kind === "dropped_quantity") return status === "ok";
  return status === "blocked";
}

type ProtocolRow = {
  file: string;
  chars: number;
  steps: number;
  quantities: number;
  timers: number;
  ok: number;
  flagged: number;
  blocked: number;
};

async function main() {
  const files = (await readdir(DIR)).filter((f) => f.endsWith(".txt")).sort();
  const rows: ProtocolRow[] = [];
  const cases: Case[] = [];
  const baseBlocked: { file: string; step: number; text: string; issues: string[] }[] = [];

  for (const file of files) {
    const text = await readFile(new URL(file, DIR), "utf8");
    const drafts = splitProtocol(text);
    const steps: GuardedStep[] = guardProtocol(drafts, text);
    const count = (s: string) => steps.filter((x) => x.status === s).length;
    rows.push({
      file,
      chars: text.length,
      steps: steps.length,
      quantities: steps.reduce((n, s) => n + s.quantities.length, 0),
      timers: steps.reduce((n, s) => n + s.timers.length, 0),
      ok: count("ok"),
      flagged: count("flagged"),
      blocked: count("blocked"),
    });
    for (const s of steps) {
      if (s.status === "blocked")
        baseBlocked.push({ file, step: s.index + 1, text: s.text, issues: s.issues.map((i) => i.code) });
    }

    drafts.forEach((draft, i) => {
      if (steps[i]?.status === "blocked") return;
      for (const m of mutations(draft)) {
        const guarded = guardProtocol([{ text: m.text, source: draft.source }], text)[0];
        cases.push({
          file,
          step: i + 1,
          kind: m.kind,
          before: draft.text,
          after: m.text,
          status: guarded?.status ?? "missing",
        });
      }
    });
  }

  const kinds: Kind[] = [
    "changed_value",
    "swapped_unit",
    "invented_number",
    "dropped_quantity",
    "same_value_rewritten",
  ];
  const byKind = kinds.map((kind) => {
    const all = cases.filter((c) => c.kind === kind);
    const misses = all.filter((c) => failed(kind, c.status));
    return { kind, cases: all.length, misses: misses.length };
  });
  const totals = rows.reduce(
    (t, r) => ({
      steps: t.steps + r.steps,
      quantities: t.quantities + r.quantities,
      timers: t.timers + r.timers,
      blocked: t.blocked + r.blocked,
      flagged: t.flagged + r.flagged,
    }),
    { steps: 0, quantities: 0, timers: 0, blocked: 0, flagged: 0 },
  );
  const wrongReached = byKind.filter((k) => HARMFUL.has(k.kind)).reduce((n, k) => n + k.misses, 0);
  const harmfulCases = byKind.filter((k) => HARMFUL.has(k.kind)).reduce((n, k) => n + k.cases, 0);
  const misses = cases.filter((c) => failed(c.kind, c.status));

  await writeFile(
    new URL("offline-baseline.json", OUT),
    `${JSON.stringify({ totals, byKind, wrongReached, harmfulCases, rows, baseBlocked, misses }, null, 2)}\n`,
  );

  const md = [
    "# Offline baseline",
    "",
    "Generated by `npx tsx scripts/eval.ts` on the 20 protocols in `eval/protocols/` (OpenWetWare,",
    "CC BY-SA 3.0). No model: the line splitter drafts the steps, then each step with a quantity is",
    "corrupted the ways a model gets numbers wrong, and the guard decides what reaches the lens.",
    "",
    `- Protocols: ${rows.length}, steps: ${totals.steps}, quantities: ${totals.quantities}, timers: ${totals.timers}`,
    `- Steps the guard blocks on the untouched protocol text (false blocks): ${totals.blocked}`,
    `- Wrong numbers reaching the lens: **${wrongReached} of ${harmfulCases}** corrupted steps`,
    "",
    "| Corruption | Cases | Misses | Miss means |",
    "| --- | --- | --- | --- |",
    ...byKind.map(
      (k) =>
        `| ${k.kind.replaceAll("_", " ")} | ${k.cases} | ${k.misses} | ${
          HARMFUL.has(k.kind)
            ? "wrong number shown"
            : k.kind === "dropped_quantity"
              ? "drop passed as ok"
              : "correct step blocked"
        } |`,
    ),
    "",
    "Limits of this baseline: the corruptions are scripted, one per kind on the first quantity of",
    "each step, so they measure the guard and leave the model untested. Steps are the splitter's",
    'lines, notes included. Units the reader does not know yet ("42^oC", "4C") are guarded only',
    "as bare numbers. The model run uses the same harness once a key and spend are approved.",
    "",
    "| Protocol | Steps | Quantities | Timers | Ok | Flagged | Blocked |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map(
      (r) =>
        `| ${r.file} | ${r.steps} | ${r.quantities} | ${r.timers} | ${r.ok} | ${r.flagged} | ${r.blocked} |`,
    ),
    "",
  ];
  await writeFile(new URL("RESULTS.md", OUT), md.join("\n"));
  console.log(md.slice(5, 20).join("\n"));
  if (misses.length > 0) console.log(JSON.stringify(misses.slice(0, 15), null, 2));
  if (baseBlocked.length > 0) console.log(JSON.stringify(baseBlocked.slice(0, 10), null, 2));
}

await main();
