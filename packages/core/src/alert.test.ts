import { describe, expect, it } from "vitest";
import { alertText, hasLink, isTimerLabel, takenText, takerName } from "./alert";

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

describe("takerName", () => {
  it("keeps a first name and the last initial", () => {
    expect(takerName("Rina", "Putri")).toBe("Rina P.");
  });
  it("drops control characters and clips long names", () => {
    expect(takerName("Ri\u0000na‮")).toBe("Rina");
    expect(takerName("A".repeat(40))).toHaveLength(24);
  });
  it("never shows a link or mention", () => {
    expect(takerName("visit evil.com")).toBe("A teammate");
    expect(takerName("   ")).toBe("A teammate");
  });
});

describe("takenText", () => {
  it("adds who has the timer under the alert", () => {
    const alert = {
      kind: "done",
      runTitle: "PCR",
      stepNumber: 3,
      stepText: "Spin 10 min",
      timerLabel: "10 min",
    } as const;
    expect(takenText(alert, "Rina")).toMatch(/timer is done.*\n🙋 Rina has it\.$/s);
  });
});
