import { describe, expect, it } from "vitest";
import { guardProtocol } from "./guard";
import { markSummary, notesForVisit, runRecordText } from "./record";
import { addNote, endRun, next, startRun } from "./runner";

const protocol = "Add 200 µL buffer. Incubate for 5 min.";
const steps = guardProtocol(
  [
    { text: "Add 200 µL buffer", source: "Add 200 µL buffer." },
    { text: "Incubate for 5 min", source: "Incubate for 5 min." },
  ],
  protocol,
);

describe("run record", () => {
  it("attaches each note to the visit it was taken in", () => {
    let run = startRun("r1", "Miniprep", steps, 0);
    run = addNote(run, "used 210 µL", 1_000).run;
    run = next(run, 60_000).run;
    run = endRun(run, 420_000).run;
    const [first, second] = run.visits;
    if (!first || !second) throw new Error("expected two visits");
    expect(notesForVisit(run, first).map((n) => n.text)).toEqual(["used 210 µL"]);
    expect(notesForVisit(run, second)).toEqual([]);
  });

  it("writes the whole record as text with times, notes and sources", () => {
    let run = startRun("r1", "Miniprep", steps, 0);
    run = addNote(run, "used 210 µL", 1_000).run;
    run = next(run, 60_000).run;
    run = endRun(run, 420_000).run;
    const text = runRecordText(run);
    expect(text).toContain("Total time 7:00. 1 deviation notes.");
    expect(text).toContain("Step 1 (1:00): Add 200 µL buffer");
    expect(text).toContain("    Note: used 210 µL");
    expect(text).toContain("2. Incubate for 5 min  (source: Incubate for 5 min.)");
  });
});

describe("run record with samples", () => {
  it("lists tube times and recomputes the mix from the step text", () => {
    const mix = "Make a master mix with 10 µL buffer per reaction.";
    const [mixStep] = guardProtocol([{ text: mix, source: mix }], mix);
    const [addStep] = steps;
    if (!mixStep || !addStep) throw new Error("expected steps");
    const batch = [
      { ...mixStep, scale: "mix" as const },
      { ...addStep, scale: "each" as const },
    ];
    let run = startRun("r1", "PCR", batch, 0, 2);
    run = next(run, 500).run; // reagent 1 of the mix
    run = next(run, 1_000).run; // on to the each step
    run = next(run, 2_000).run;
    run = next(run, 3_000).run;
    run = endRun(run, 60_000).run;
    const text = runRecordText(run);
    expect(text).toContain("    Reagent 1 (00:00:00 to 00:00:00 UTC)");
    expect(text).toContain("2 samples. Total time 1:00.");
    expect(text).toContain("    Tubes 1-2 (00:00:02 to 00:00:03 UTC)");
    expect(text).toContain("[master mix: 10 µL x 3 = 30 µL]");
    expect(text).toContain("[each of 2 tubes]");
  });
});

describe("timer takes", () => {
  it("puts who took a timer under the visit of its step", () => {
    let run = startRun("r", "Miniprep", steps, 0);
    run = next(run, 60_000).run;
    run = endRun(run, 900_000).run;
    const text = runRecordText({
      ...run,
      takes: [{ stepIndex: 1, label: "5 min", name: "Rina P.", at: 120_000 }],
    });
    expect(text).toMatch(/Step 2[^\n]*\n {4}5 min timer taken by Rina P\. \(00:02:00 UTC\)/);
    expect(text.match(/taken by/g)).toHaveLength(1);
  });

  it("names wells instead of tube numbers past 12 samples", () => {
    const at = (item: number) => ({ stepIndex: 0, item, at: item * 1000 });
    expect(markSummary([at(1), at(14)], "each", 24)).toBe("Wells A1-B2 (00:00:01 to 00:00:14 UTC)");
    expect(markSummary([at(1), at(8)], "each", 8)).toBe("Tubes 1-8 (00:00:01 to 00:00:08 UTC)");
  });
});
