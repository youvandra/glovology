import { describe, expect, it } from "vitest";
import { guardProtocol } from "./guard";
import { notesForVisit, runRecordText } from "./record";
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
