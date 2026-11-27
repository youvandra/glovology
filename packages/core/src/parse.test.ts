import { describe, expect, it } from "vitest";
import { guardProtocol } from "./guard";
import { ParseError, readDraftSteps, splitProtocol } from "./parse";

describe("readDraftSteps", () => {
  it("reads steps from a fenced reply and drops empty ones", () => {
    const reply =
      '```json\n{"steps":[{"text":"Add 200 µL","source":"Add 200 µL."},{"text":"","source":"x"}]}\n```';
    expect(readDraftSteps(reply)).toEqual([{ text: "Add 200 µL", source: "Add 200 µL." }]);
  });

  it("names what is wrong with a bad reply", () => {
    expect(() => readDraftSteps("sorry")).toThrow(ParseError);
    expect(() => readDraftSteps("{not json}")).toThrow("not valid JSON");
    expect(() => readDraftSteps('{"items":[]}')).toThrow("no steps list");
  });
});

describe("splitProtocol", () => {
  it("splits numbered lines and joins wrapped lines", () => {
    const text = "Materials\n1. Add 200 µL buffer\n   to the pellet.\n2) Incubate 5 min.\n- Spin 1 min.";
    expect(splitProtocol(text).map((s) => s.text)).toEqual([
      "Add 200 µL buffer to the pellet.",
      "Incubate 5 min.",
      "Spin 1 min.",
    ]);
  });

  it("falls back to sentences and always passes the guard", () => {
    const text = "Add 200 µL buffer. Incubate at 37 °C for 5 min.";
    const steps = guardProtocol(splitProtocol(text), text);
    expect(steps.map((s) => s.status)).toEqual(["ok", "ok"]);
  });
});
