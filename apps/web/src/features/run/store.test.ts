import { guardProtocol } from "@app/core/guard";
import { endRun, next, startRun } from "@app/core/runner";
import { describe, expect, it } from "vitest";
import { readRun } from "./store";

const protocol = "Add 200 µL buffer. Incubate for 5 min.";
const steps = guardProtocol(
  [
    { text: "Add 200 µL buffer", source: "Add 200 µL buffer." },
    { text: "Incubate for 5 min", source: "Incubate for 5 min." },
  ],
  protocol,
);

describe("readRun", () => {
  it("brings back an unfinished run exactly as saved", () => {
    const run = next(startRun("r1", "Miniprep", steps, 1_000), 2_000).run;
    expect(readRun(JSON.stringify(run))).toEqual(run);
  });

  it("keeps an ended run so an unsaved log is never lost", () => {
    const ended = endRun(startRun("r1", "Miniprep", steps, 1_000), 2_000).run;
    expect(readRun(JSON.stringify(ended))).toEqual(ended);
  });

  it("drops a broken value and an out-of-range step", () => {
    const run = startRun("r1", "Miniprep", steps, 1_000);
    expect(readRun("")).toBeNull();
    expect(readRun("{not json")).toBeNull();
    expect(readRun(JSON.stringify({ ...run, current: 9 }))).toBeNull();
    expect(readRun(JSON.stringify({ ...run, steps: [] }))).toBeNull();
  });
});
