import { describe, expect, it } from "vitest";
import { guardStep } from "./guard";
import { extractQuantities } from "./quantities";
import { clampSamples, mixFactor, mixLines, mixLineText, multiplyDecimal, suggestScale } from "./scale";

const checked = (text: string) => guardStep({ text, source: text }, text, 0);

describe("mixFactor", () => {
  it("adds one spare, and 10% for big batches", () => {
    expect(mixFactor(1)).toBe(2);
    expect(mixFactor(8)).toBe(9);
    expect(mixFactor(10)).toBe(11);
    expect(mixFactor(24)).toBe(27);
    expect(mixFactor(96)).toBe(106);
    expect(mixFactor(0)).toBe(1);
    expect(mixFactor(2.5)).toBe(1);
  });
});

describe("multiplyDecimal", () => {
  it("multiplies exactly, with no float tail", () => {
    expect(multiplyDecimal("250", 11)).toBe("2750");
    expect(multiplyDecimal("0.1", 3)).toBe("0.3");
    expect(multiplyDecimal("2.5", 9)).toBe("22.5");
    expect(multiplyDecimal("0.05", 20)).toBe("1");
    expect(multiplyDecimal("31.5", 27)).toBe("850.5");
    expect(multiplyDecimal("0.025", 4)).toBe("0.1");
  });

  it("refuses ranges and odd input", () => {
    expect(multiplyDecimal("5-10", 3)).toBeNull();
    expect(multiplyDecimal("1e3", 3)).toBeNull();
    expect(multiplyDecimal("2", 1.5)).toBeNull();
  });
});

describe("mixLines", () => {
  const step = checked(
    "Make a master mix with, per reaction, 10 µL 5x reaction buffer, 1 µL 10 mM dNTPs, 0.5 µL polymerase and 31.5 µL water.",
  );

  it("scales volumes only, from the checked quantities, with the reagent after each", () => {
    const lines = mixLines(step, "mix", 8);
    expect(lines.map(mixLineText)).toEqual([
      "10 µL x 9 = 90 µL",
      "1 µL x 9 = 9 µL",
      "0.5 µL x 9 = 4.5 µL",
      "31.5 µL x 9 = 283.5 µL",
    ]);
    expect(lines.map((l) => l.reagent)).toEqual(["5x reaction buffer", "10 mM dNTPs", "polymerase", "water"]);
  });

  it("gives nothing for one sample, a step that is not a mix, or a blocked step", () => {
    expect(mixLines(step, "mix", 1)).toEqual([]);
    expect(mixLines(step, "each", 8)).toEqual([]);
    const blocked = guardStep({ text: "Add 20 µL water", source: "Add 2 µL water" }, "Add 2 µL water", 0);
    expect(blocked.status).toBe("blocked");
    expect(mixLines(blocked, "mix", 8)).toEqual([]);
  });

  it("leaves ranges, times and temperatures alone", () => {
    const lines = mixLines(
      checked("Make a master mix of 5-10 µL buffer and 2 µL dye, keep at 4 °C for 5 min."),
      "mix",
      4,
    );
    expect(lines.map(mixLineText)).toEqual(["2 µL x 5 = 10 µL"]);
  });
});

describe("suggestScale", () => {
  it("reads the protocol's words", () => {
    expect(suggestScale(checked("Prepare a master mix of 10 µL buffer per reaction."))).toBe("mix");
    expect(suggestScale(checked("Pipette 48 µL master mix into each PCR tube."))).toBe("each");
    expect(suggestScale(checked("Add 250 µL lysis buffer to each tube."))).toBe("each");
    expect(suggestScale(checked("Centrifuge at 13000 rpm for 10 min."))).toBe("once");
    // Nothing to multiply, so not a mix.
    expect(suggestScale(checked("Prepare the master mix on ice."))).toBe("once");
  });
});

describe("clampSamples", () => {
  it("keeps 1 to 96 whole samples", () => {
    expect(clampSamples(0)).toBe(1);
    expect(clampSamples(8.7)).toBe(8);
    expect(clampSamples(500)).toBe(96);
    expect(clampSamples(Number.NaN)).toBe(1);
  });
});

describe("mix reagent names and decimal commas", () => {
  it("names the reagent when the step spells its number", () => {
    const protocol = "Make a master mix with ten µL 5x buffer per reaction.";
    const step = guardStep({ text: "Make a master mix: ten µL 5x buffer.", source: protocol }, protocol, 0);
    expect(mixLines(step, "mix", 8)[0]?.reagent).toBe("5x buffer");
  });

  it("reads 0,500 mL as half a millilitre", () => {
    expect(extractQuantities("Add 0,500 mL")[0]?.value).toBe("0.500");
    expect(extractQuantities("Spin at 12,000 rpm")[0]?.value).toBe("12000");
  });
});
