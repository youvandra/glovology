import { describe, expect, it } from "vitest";
import { canStart, guardProtocol, guardStep } from "./guard";
import { durationSeconds, extractNumbers, extractQuantities } from "./quantities";

const PROTOCOL = `1. Add 200 µL of lysis buffer to the pellet and vortex for 15 s.
2. Incubate at 37 °C for 5 min.
3. Centrifuge at 12,000 x g for 10 min at 4°C.
4. Wash the pellet with 500 ul 70% ethanol and repeat 2 times.
5. Incubate overnight at 4 °C, or 2–3 h at room temperature.`;

const line = (n: number) => PROTOCOL.split("\n")[n - 1] ?? "";

describe("extractQuantities", () => {
  it("reads units in their common spellings", () => {
    const q = extractQuantities("Add 200 µL, then 500 ul, then 1.5 mL and 2 microliters");
    expect(q.map((x) => `${x.value} ${x.unit}`)).toEqual(["200 µL", "500 µL", "1.5 mL", "2 µL"]);
  });

  it("reads temperatures typed without a degree sign, and keeps their minus", () => {
    const q = extractQuantities(
      "Heat shock at 42^oC, keep at 4C, 37 oC, store at -80 degrees or -20°, -20 to -80 °C",
    );
    expect(q.map((x) => `${x.value} ${x.unit}`)).toEqual([
      "42 °C",
      "4 °C",
      "37 °C",
      "-80 °C",
      "-20 °C",
      "-20..-80 °C",
    ]);
  });

  it("does not read a spaced C, a dash before a volume, or Fahrenheit as Celsius", () => {
    const q = extractQuantities("Use 4 C cells, add -5 µL, warm to 98 degrees F");
    expect(q.map((x) => `${x.value} ${x.unit} [${x.raw}]`)).toEqual(["5 µL [5 µL]", "98 °F [98 degrees F]"]);
  });

  it("blocks a lost minus sign on a temperature", () => {
    const protocol = "Store the stock at -80 °C.";
    const step = guardStep({ text: "Store the stock at 80 °C", source: protocol }, protocol, 0);
    expect(step.status).toBe("blocked");
  });

  it("reads temperature, force, speed and duration", () => {
    const q = extractQuantities("Spin at 500 x g, 3000 rpm for 10 min at 4°C, then 15 s");
    expect(q.map((x) => `${x.value} ${x.unit}`)).toEqual(["500 ×g", "3000 rpm", "10 min", "4 °C", "15 s"]);
  });

  it("keeps ranges and decimal commas", () => {
    const q = extractQuantities("Incubate 2–3 h, then add 0,5 mL");
    expect(q.map((x) => `${x.value} ${x.unit}`)).toEqual(["2..3 h", "0.5 mL"]);
  });

  it("reads a thousands separator as part of the number", () => {
    const q = extractQuantities("Centrifuge at 12,000 x g, then 0,5 mL");
    expect(q.map((x) => `${x.value} ${x.unit}`)).toEqual(["12000 ×g", "0.5 mL"]);
  });

  it("does not read a unit out of an ordinary word", () => {
    expect(extractQuantities("Use 5 mice and 3 samples per Mineral plate")).toEqual([]);
  });

  it("finds bare numbers", () => {
    expect(extractNumbers("repeat 2 times in tube 3")).toEqual(["2", "3"]);
  });

  it("turns durations into timer seconds, using the low end of a range", () => {
    const [a, b] = extractQuantities("5 min then 2-3 h");
    expect(a && durationSeconds(a)).toBe(300);
    expect(b && durationSeconds(b)).toBe(7200);
  });
});

describe("guardStep", () => {
  it("passes a step whose numbers all come from its source", () => {
    const step = guardStep({ text: "Incubate 37 °C, 5 min", source: line(2) }, PROTOCOL, 1);
    expect(step.status).toBe("ok");
    expect(step.timers).toEqual([{ label: "5 min", seconds: 300 }]);
  });

  it("blocks a number the protocol never gave", () => {
    const step = guardStep({ text: "Incubate 37 °C, 7 min", source: line(2) }, PROTOCOL, 1);
    expect(step.status).toBe("blocked");
    expect(step.issues.map((i) => i.code)).toContain("number_not_in_source");
    expect(step.timers).toEqual([]);
  });

  it("blocks a unit swap and says what the protocol has", () => {
    const step = guardStep({ text: "Add 200 mL lysis buffer, vortex 15 s", source: line(1) }, PROTOCOL, 0);
    expect(step.status).toBe("blocked");
    expect(step.issues[0]?.message).toBe("Step says 200 mL, protocol says 200 µL.");
  });

  it("blocks a value moved onto another reagent in the same sentence", () => {
    const source = "Block in 5% milk, 50 mM NaF, 5 mM Na3VO4 for 2 h.";
    const step = guardStep({ text: "Block in 5 mM milk, 50 mM NaF, 5 mM Na3VO4 for 2 h", source }, source, 0);
    expect(step.status).toBe("blocked");
    expect(step.issues[0]?.message).toBe("5 mM appears more often than in the protocol.");
    expect(step.issues.map((i) => i.code)).toContain("dropped_quantity");
  });

  it("reads a number next to a factor the same way on both sides", () => {
    const source = "Treats ~30 lanes or 2-3 (6x12 cm) membranes.";
    expect(guardStep({ text: source, source }, source, 0).status).toBe("ok");
  });

  it("blocks a source quote that is not in the protocol", () => {
    const step = guardStep({ text: "Incubate 5 min", source: "Incubate for 5 min." }, PROTOCOL, 1);
    expect(step.issues.map((i) => i.code)).toContain("source_not_found");
  });

  it("blocks a bare number that is not in the source", () => {
    const step = guardStep(
      { text: "Wash with 500 µL 70% ethanol, repeat 3 times", source: line(4) },
      PROTOCOL,
      3,
    );
    expect(step.issues.map((i) => i.code)).toEqual(["bare_number_not_in_source", "dropped_number"]);
  });

  it("checks spelled numbers like digits", () => {
    const source = "Invert the tube 6 times.";
    const words = guardStep({ text: "Invert ten times", source }, source, 0);
    expect(words.status).toBe("blocked");
    expect(words.issues[0]?.code).toBe("bare_number_not_in_source");
    const same = guardStep({ text: "Invert six times", source }, source, 0);
    expect(same.status).toBe("ok");
    const spelledSource = "Incubate for five minutes, mix twice.";
    expect(
      guardStep({ text: "Incubate 5 min, mix 2 times", source: spelledSource }, spelledSource, 0).status,
    ).toBe("ok");
  });

  it("flags a count the step leaves out, and skips list numbers", () => {
    const source = "3. Invert the tube 6 times.";
    const step = guardStep({ text: "Invert gently", source }, source, 0);
    expect(step.status).toBe("flagged");
    expect(step.issues.map((i) => `${i.code} ${i.raw}`)).toEqual(["dropped_number 6"]);
  });

  it("treats 1.0 mL and 1 mL as the same number", () => {
    const source = "Add 1 mL buffer.";
    expect(guardStep({ text: "Add 1.0 mL buffer", source }, source, 0).status).toBe("ok");
    expect(guardStep({ text: "Add 1.5 mL buffer", source }, source, 0).status).toBe("blocked");
  });

  it("finds a source retyped with other quotes, micro sign or dashes", () => {
    const protocol = "Add 250 µL of \u201cP1\u201d buffer and incubate 2\u20133 h.";
    const step = guardStep(
      {
        text: "Add 250 µL P1 buffer, incubate 2-3 h",
        source: `Add 250 uL of "P1" buffer and incubate 2-3 h.`,
      },
      protocol,
      0,
    );
    expect(step.issues.map((i) => i.code)).not.toContain("source_not_found");
  });

  it("flags a quantity the step dropped, without blocking it", () => {
    const step = guardStep({ text: "Centrifuge 12,000 x g, 10 min", source: line(3) }, PROTOCOL, 2);
    expect(step.status).toBe("flagged");
    expect(step.issues.map((i) => i.raw)).toEqual(["4°C"]);
  });

  it("flags values outside the usual bench range", () => {
    const protocol = "Incubate at 150 °C for 10 days.";
    const step = guardStep({ text: "Incubate 150 °C, 10 days", source: protocol }, protocol, 0);
    expect(step.status).toBe("flagged");
    expect(step.issues.map((i) => i.code)).toEqual(["out_of_range", "out_of_range"]);
  });

  it("matches the source across line breaks and spacing", () => {
    const protocol = "Incubate at\n37 °C   for 5 min.";
    const step = guardStep(
      { text: "Incubate 37 °C, 5 min", source: "Incubate at 37 °C for 5 min." },
      protocol,
      0,
    );
    expect(step.status).toBe("ok");
  });
});

describe("canStart", () => {
  it("refuses to start while any step is blocked", () => {
    const steps = guardProtocol(
      [
        { text: "Incubate 37 °C, 5 min", source: line(2) },
        { text: "Incubate 37 °C, 7 min", source: line(2) },
      ],
      PROTOCOL,
    );
    expect(canStart(steps)).toBe(false);
    expect(canStart(steps.slice(0, 1))).toBe(true);
    expect(canStart([])).toBe(false);
  });
});

describe("source quotes", () => {
  const protocol = "Incubate at room temperature for 16 min. Add 250 µL buffer. Spin at 1.5 x g for 2 min.";
  const status = (text: string, source: string) => guardStep({ text, source }, protocol, 0);

  it("blocks a quote cut out of a longer number", () => {
    for (const [text, source] of [
      ["Incubate 6 min.", "6 min."],
      ["Add 50 µL buffer.", "50 µL buffer."],
      ["Spin at 5 x g.", "5 x g for 2 min."],
    ] as const) {
      const step = status(text, source);
      expect(step.status).toBe("blocked");
      expect(step.issues.map((i) => i.code)).toContain("source_not_found");
    }
  });

  it("blocks a quote that starts inside a word", () => {
    expect(status("Cubate 16 min.", "cubate at room temperature for 16 min.").status).toBe("blocked");
  });

  it("accepts a whole sentence or a whole clause", () => {
    expect(
      status("Incubate 16 min at room temperature.", "Incubate at room temperature for 16 min.").status,
    ).toBe("ok");
    expect(status("Add 250 µL buffer.", "Add 250 µL buffer").status).toBe("ok");
  });
});
