import { guardProtocol } from "@app/core/guard";
import { addNote, endRun, markTaken, next, setHeld, startRun, startTimers, tick } from "@app/core/runner";
import { OsEventTypeList, Sys_ItemEvent, Text_ItemEvent } from "@evenrealities/even_hub_sdk";
import { describe, expect, it } from "vitest";
import { toAction } from "./input";
import { lensText, lensView } from "./view";

describe("toAction", () => {
  it("reads a tap with no event type as next", () => {
    expect(toAction({ sysEvent: new Sys_ItemEvent({ eventSource: 1 }) })).toEqual({ type: "next" });
  });

  it("maps double tap, swipes and long press", () => {
    const text = (eventType: OsEventTypeList) => ({ textEvent: new Text_ItemEvent({ eventType }) });
    expect(toAction(text(OsEventTypeList.DOUBLE_CLICK_EVENT))).toEqual({ type: "back" });
    expect(toAction(text(OsEventTypeList.SCROLL_BOTTOM_EVENT))).toEqual({ type: "timers" });
    expect(toAction(text(OsEventTypeList.SCROLL_TOP_EVENT))).toEqual({ type: "source" });
    expect(toAction(text(OsEventTypeList.LONG_PRESS_EVENT))).toEqual({ type: "hold" });
    expect(toAction(text(OsEventTypeList.LONG_PRESS_RELEASE_EVENT))).toEqual({ type: "release" });
  });

  it("ignores IMU reports and empty events", () => {
    const imu = new Sys_ItemEvent({ eventType: OsEventTypeList.IMU_DATA_REPORT });
    expect(toAction({ sysEvent: imu })).toBeNull();
    expect(toAction({})).toBeNull();
  });
});

const PROTOCOL = "Add 200 µL buffer. Incubate at 37 °C for 5 min.";
const steps = guardProtocol(
  [
    { text: "Add 200 µL buffer", source: "Add 200 µL buffer." },
    { text: "Incubate 37 °C, 5 min", source: "Incubate at 37 °C for 5 min." },
  ],
  PROTOCOL,
);
const T0 = 1_000_000;

describe("lensView", () => {
  it("shows the step number, the step and a timer hint", () => {
    const run = next(startRun("r", "Miniprep", steps, T0), T0).run;
    expect(lensView(run, T0)).toEqual({
      header: "STEP 2/2  Miniprep",
      body: "Incubate 37 °C, 5 min",
      next: "",
      footer: "Swipe down to start 5 min",
    });
  });

  it("previews the next step on a dim line, and shows the undo hint there while a note is fresh", () => {
    const run = startRun("r", "Miniprep", steps, T0);
    expect(lensView(run, T0).next).toBe("Next: Incubate 37 °C, 5 min");
    expect(lensView(run, T0, "source").next).toBe("");
    const noted = addNote(run, "used 210 µL", T0).run;
    expect(lensView(noted, T0 + 1_000).next).toBe("Double-tap to undo (4s)");
  });

  it("counts a running timer down and marks it done", () => {
    let run = startTimers(next(startRun("r", "Miniprep", steps, T0), T0).run, T0).run;
    expect(lensView(run, T0 + 18_000).footer).toBe("5 min 4:42");
    run = tick(run, T0 + 300_000, T0).run;
    expect(lensView(run, T0 + 301_000).footer).toBe("5 min DONE");
  });

  it("starts a finished timer again under a new id, and never twice while running", () => {
    let run = startTimers(next(startRun("r", "Miniprep", steps, T0), T0).run, T0).run;
    expect(startTimers(run, T0 + 1_000).run.timers).toHaveLength(1);
    const first = run.timers[0]?.id;
    run = setHeld(run, first ?? "", true);
    run = tick(run, T0 + 300_000, T0).run;
    run = startTimers(run, T0 + 310_000).run;
    expect(run.timers).toHaveLength(2);
    expect(run.timers[1]?.id).not.toBe(first);
    expect(run.timers[1]?.held).toBeUndefined();
    // The restarted timer is not held, so its alerts come from the phone.
    const effects = tick(run, T0 + 610_000, T0 + 310_000).effects;
    expect(effects.some((e) => e.type === "timer_done" && !e.timer.held)).toBe(true);
  });

  it("names the teammate who took the timer from Telegram, first taker kept", () => {
    let run = startTimers(next(startRun("r", "Miniprep", steps, T0), T0).run, T0).run;
    const id = run.timers[0]?.id ?? "";
    run = markTaken(run, id, { name: "Rina P.", at: T0 + 5_000 });
    expect(markTaken(run, id, { name: "Budi", at: T0 + 6_000 })).toBe(run);
    expect(markTaken(run, "9:9", { name: "Budi", at: T0 })).toBe(run);
    expect(lensView(run, T0 + 18_000).footer).toBe("5 min 4:42 (Rina)");
    run = tick(run, T0 + 300_000, T0).run;
    expect(lensView(run, T0 + 301_000).footer).toBe("5 min DONE (Rina)");
  });

  it("shows a fresh note with its undo countdown", () => {
    const run = addNote(startRun("r", "Miniprep", steps, T0), "used 210 µL", T0).run;
    expect(lensView(run, T0 + 1_200)).toMatchObject({
      body: "Add 200 μL buffer\nNoted: used 210 μL",
      next: "Double-tap to undo (4s)",
    });
    expect(lensView(run, T0 + 6_000).body).toBe("Add 200 μL buffer");
  });

  it("shows the protocol source on request and a summary at the end", () => {
    const run = startRun("r", "Miniprep", steps, T0);
    expect(lensView(run, T0, "source").body).toBe("Protocol says:\nAdd 200 μL buffer.");
    const ended = endRun(run, T0 + 65_000).run;
    expect(lensView(ended, T0 + 65_000).body).toBe("Run complete in 1:05.\n0 notes recorded.");
  });
});

describe("lensText", () => {
  it("swaps the micro sign the G2 font lacks for Greek mu", () => {
    expect(lensText("Add 250 µL buffer")).toBe("Add 250 μL buffer");
    expect(lensText("Add 250 μL buffer")).toBe("Add 250 μL buffer");
  });

  it("is applied to every line of the run view", () => {
    const protocol = "Add 250 µL buffer.";
    const run = startRun("r", "µ prep", guardProtocol([{ text: protocol, source: protocol }], protocol), 0);
    const view = lensView(run, 0);
    expect(`${view.header}${view.body}`).not.toContain("µ");
  });
});

describe("hidden lens", () => {
  it("clears the step and keeps running timers", () => {
    const protocol = "Incubate for 5 min.";
    const s = guardProtocol([{ text: "Incubate for 5 min", source: protocol }], protocol);
    const run = startTimers(startRun("r", "Prep", s, 0), 0).run;
    const view = lensView(run, 1_000, "hidden");
    expect(view.header).toBe("");
    expect(view.body).toBe("");
    expect(view.footer).toContain("4:59");
  });
});

describe("lensView with samples", () => {
  const mixProtocol =
    "Make a master mix with, per reaction, 10 µL buffer and 2.5 µL primer. Add 20 µL to each tube.";
  const batch = guardProtocol(
    [
      {
        text: "Make a master mix with, per reaction, 10 µL buffer and 2.5 µL primer.",
        source: "Make a master mix with, per reaction, 10 µL buffer and 2.5 µL primer.",
      },
      { text: "Add 20 µL to each tube.", source: "Add 20 µL to each tube." },
    ],
    mixProtocol,
  ).map((s, i) => ({ ...s, scale: i === 0 ? ("mix" as const) : ("each" as const) }));

  it("walks the mix one reagent at a time with batch totals", () => {
    let run = startRun("r1", "PCR", batch, T0, 8);
    let view = lensView(run, T0);
    expect(view.header).toBe("STEP 1/2  REAGENT 1/2  PCR");
    expect(view.body).toBe("MIX x9 (8 + 1 spare)\n90 μL buffer");
    expect(view.next).toBe("□□  0/2  Next: 22.5 μL primer");
    expect(view.footer).toBe("Tap: buffer added  ·  Double-tap: undo");
    run = next(run, T0 + 1_000).run;
    run = next(run, T0 + 2_000).run;
    view = lensView(run, T0 + 2_000);
    expect(run.current).toBe(0);
    expect(view.body).toBe("MIX x9 (8 + 1 spare)\nAll 2 reagents added. Mix and spin down.");
    expect(view.footer).toBe("Tap: next");
    run = next(run, T0 + 3_000).run;
    expect(run.current).toBe(1);
  });

  it("counts tubes in the header, the box row and the footer", () => {
    let run = startRun("r1", "PCR", batch, T0, 4);
    for (let i = 1; i <= 4; i++) run = next(run, T0 + i * 1_000).run;
    const view = lensView(run, T0 + 4_000);
    expect(view.header).toBe("STEP 2/2  TUBE 2/4  PCR");
    expect(view.next).toBe("1/4 done  ·  now tube 2");
    expect(view.plate).toEqual({ total: 4, done: 1 });
    expect(view.footer).toBe("Tap: tube 2 done  ·  Double-tap: undo");
    for (let i = 0; i < 3; i++) run = next(run, T0 + 10_000 + i).run;
    expect(run.current).toBe(1);
    expect(lensView(run, T0 + 20_000).footer).toBe("All 4 tubes done  ·  Tap: next");
    expect(lensView(run, T0 + 20_000).next).toBe("4/4 done");
    expect(lensView(run, T0 + 20_000, "source").plate).toBeUndefined();
  });

  it("names wells in plate order once a batch passes 12", () => {
    let run = startRun("r1", "PCR", batch, T0, 24);
    for (let i = 1; i <= 2; i++) run = next(run, T0 + i * 1_000).run;
    for (let i = 0; i < 13; i++) run = next(run, T0 + 10_000 + i).run;
    const view = lensView(run, T0 + 20_000);
    expect(view.header).toBe("STEP 2/2  WELL B1 13/24  PCR");
    expect(view.footer).toBe("Tap: well B1 done  ·  Double-tap: undo");
  });
});
