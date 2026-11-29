import { describe, expect, it } from "vitest";
import { guardProtocol } from "./guard";
import {
  activeTimers,
  addNote,
  back,
  endRun,
  formatClock,
  itemsLeft,
  next,
  RunError,
  startRun,
  startTimers,
  stepScale,
  tick,
  undoNote,
} from "./runner";

const PROTOCOL = "Add 200 µL buffer. Incubate at 37 °C for 5 min. Spin for 2 min.";
const steps = guardProtocol(
  [
    { text: "Add 200 µL buffer", source: "Add 200 µL buffer." },
    { text: "Incubate 37 °C, 5 min", source: "Incubate at 37 °C for 5 min." },
    { text: "Spin 2 min", source: "Spin for 2 min." },
  ],
  PROTOCOL,
);
const T0 = 1_000_000;

describe("run navigation", () => {
  it("moves forward and back and records each visit", () => {
    let run = startRun("r1", "Test", steps, T0);
    run = next(run, T0 + 10_000).run;
    run = next(run, T0 + 15_000).run; // starts the 5 min timer
    run = next(run, T0 + 20_000).run;
    expect(run.current).toBe(2);
    run = back(run, T0 + 40_000).run;
    expect(run.current).toBe(1);
    expect(run.visits.map((v) => [v.stepIndex, v.enteredAt - T0, v.leftAt && v.leftAt - T0])).toEqual([
      [0, 0, 10_000],
      [1, 10_000, 20_000],
      [2, 20_000, 40_000],
      [1, 40_000, null],
    ]);
  });

  it("refuses to start with a blocked step", () => {
    const bad = guardProtocol([{ text: "Add 250 µL buffer", source: "Add 200 µL buffer." }], PROTOCOL);
    expect(() => startRun("r", "Test", bad, T0)).toThrow(RunError);
  });
});

describe("timers", () => {
  it("starts a step's timer on the first tap and moves on with the next", () => {
    let run = next(startRun("r1", "Test", steps, T0), T0).run;
    run = next(run, T0 + 1_000).run;
    expect(run.current).toBe(1);
    expect(activeTimers(run).map((t) => t.label)).toEqual(["5 min"]);
    run = next(run, T0 + 2_000).run;
    expect(run.current).toBe(2);
    run = back(run, T0 + 3_000).run;
    // Back on the step while its timer runs, a tap moves on and never starts it twice.
    run = next(run, T0 + 4_000).run;
    expect(run.current).toBe(2);
    expect(run.timers).toHaveLength(1);
  });

  it("offers a finished step timer again on a later visit", () => {
    let run = next(next(startRun("r1", "Test", steps, T0), T0).run, T0 + 1_000).run;
    run = tick(run, T0 + 302_000, T0).run;
    run = next(run, T0 + 303_000).run;
    run = back(run, T0 + 310_000).run;
    run = next(run, T0 + 311_000).run;
    expect(run.current).toBe(1);
    expect(activeTimers(run).map((t) => t.label)).toEqual(["5 min"]);
  });

  it("starts the step timers once and lists them soonest first", () => {
    let run = next(startRun("r1", "Test", steps, T0), T0).run;
    run = startTimers(run, T0).run;
    run = startTimers(run, T0 + 1_000).run;
    run = next(run, T0 + 2_000).run;
    run = startTimers(run, T0 + 2_000).run;
    expect(activeTimers(run).map((t) => t.label)).toEqual(["2 min", "5 min"]);
  });

  it("warns a minute before the end and reports done once", () => {
    let run = startTimers(next(startRun("r1", "Test", steps, T0), T0).run, T0).run;
    const warn = tick(run, T0 + 240_000, T0);
    expect(warn.effects.map((e) => e.type)).toEqual(["timer_warning"]);
    run = warn.run;
    const done = tick(run, T0 + 300_000, T0 + 240_000);
    expect(done.effects.map((e) => e.type)).toEqual(["timer_done"]);
    expect(tick(done.run, T0 + 301_000, T0 + 300_000).effects).toEqual([]);
    expect(activeTimers(done.run)).toEqual([]);
  });
});

describe("notes", () => {
  it("attaches a note to the current step and allows undo for 5 s", () => {
    let run = next(startRun("r1", "Test", steps, T0), T0).run;
    run = addNote(run, "incubated 7 minutes, heater slow", T0 + 1_000).run;
    expect(run.notes[0]?.stepIndex).toBe(1);
    expect(undoNote(run, T0 + 5_000).run.notes).toEqual([]);
    expect(undoNote(run, T0 + 7_000).run.notes).toHaveLength(1);
  });

  it("commits a note once its undo window closes", () => {
    const run = addNote(startRun("r1", "Test", steps, T0), "bubble in tube 2", T0).run;
    expect(tick(run, T0 + 4_000, T0).effects).toEqual([]);
    expect(tick(run, T0 + 6_000, T0 + 4_000).effects.map((e) => e.type)).toEqual(["note_committed"]);
  });

  it("ignores an empty note", () => {
    const run = startRun("r1", "Test", steps, T0);
    expect(addNote(run, "   ", T0).run.notes).toEqual([]);
  });
});

describe("end", () => {
  it("closes the open visit and freezes the run", () => {
    const ended = endRun(startRun("r1", "Test", steps, T0), T0 + 5_000);
    expect(ended.run.visits[0]?.leftAt).toBe(T0 + 5_000);
    expect(next(ended.run, T0 + 6_000).run.current).toBe(0);
    expect(endRun(ended.run, T0 + 7_000).effects).toEqual([]);
  });
});

describe("formatClock", () => {
  it("formats minutes and hours", () => {
    expect(formatClock(65_000)).toBe("1:05");
    expect(formatClock(3_725_000)).toBe("1:02:05");
    expect(formatClock(-5)).toBe("0:00");
  });
});

describe("tubes at an each step", () => {
  const each = steps.map((s, i) => ({ ...s, scale: i === 0 ? ("each" as const) : ("once" as const) }));

  it("marks one tube per tap and moves on only after the last", () => {
    let run = startRun("r1", "Test", each, T0, 3);
    for (let i = 1; i <= 3; i++) run = next(run, T0 + i * 10_000).run;
    expect(run.current).toBe(0);
    expect(run.marks.map((m) => m.item)).toEqual([1, 2, 3]);
    expect(itemsLeft(run)).toBe(0);
    run = next(run, T0 + 40_000).run;
    expect(run.current).toBe(1);
  });

  it("undoes a tube only within the undo window, then goes back", () => {
    let run = startRun("r1", "Test", each, T0, 3);
    run = next(run, T0 + 1_000).run;
    run = back(run, T0 + 2_000).run;
    expect(run.marks).toEqual([]);
    run = next(run, T0 + 3_000).run;
    run = next(run, T0 + 20_000).run;
    run = back(run, T0 + 21_000).run;
    expect(run.marks.map((m) => m.item)).toEqual([1]);
    expect(run.current).toBe(0);
    run = back(run, T0 + 40_000).run;
    expect(run.marks.map((m) => m.item)).toEqual([1]);
  });

  it("runs every step once with one sample", () => {
    let run = startRun("r1", "Test", each, T0);
    expect(stepScale(run, 0)).toBe("once");
    run = next(run, T0 + 1_000).run;
    expect(run.current).toBe(1);
    expect(run.marks).toEqual([]);
  });

  it("clamps the sample count", () => {
    expect(startRun("r1", "Test", each, T0, 500).samples).toBe(96);
  });
});
