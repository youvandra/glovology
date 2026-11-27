import { describe, expect, it } from "vitest";
import { alertText, hasLink, isTimerLabel } from "./alert";

describe("timer alert", () => {
  it("takes a single duration as a label", () => {
    expect(isTimerLabel("10 min")).toBe(true);
    expect(isTimerLabel("30 s")).toBe(true);
    expect(isTimerLabel("200 µL")).toBe(false);
    expect(isTimerLabel("10 min, 5 min")).toBe(false);
    expect(isTimerLabel("call me")).toBe(false);
  });

  it("finds links and mentions and leaves bench text alone", () => {
    expect(hasLink("see www.example.org")).toBe(true);
    expect(hasLink("@labgroup now")).toBe(true);
    expect(hasLink("Spin at 13,000 x g for 1 min @ 4 °C")).toBe(false);
    expect(hasLink("Add 0.5 mL buffer P1.")).toBe(false);
  });

  it("writes the message from the fields", () => {
    const text = alertText({
      kind: "warning",
      runTitle: "Miniprep",
      stepNumber: 3,
      stepText: "Spin",
      timerLabel: "1 min",
    });
    expect(text).toBe("⏱ 1 min timer ends in 1 min. Miniprep, step 3: Spin");
  });
});
