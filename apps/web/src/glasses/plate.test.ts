import { wellName } from "@app/core/scale";
import { describe, expect, it } from "vitest";
import { PLATE_HEIGHT, PLATE_WIDTH, plateImage, plateLayout } from "./plate";

const at = (img: Uint8Array, x: number, y: number) => img[Math.round(y) * PLATE_WIDTH + Math.round(x)];

describe("plate", () => {
  it("lays out up to 12 per row, 96 as 8 x 12", () => {
    expect(plateLayout(8)).toEqual({ cols: 8, rows: 1 });
    expect(plateLayout(24)).toEqual({ cols: 12, rows: 2 });
    expect(plateLayout(96)).toEqual({ cols: 12, rows: 8 });
  });

  it("names wells A1 to H12 only past 12 samples", () => {
    expect(wellName(0, 8)).toBeNull();
    expect(wellName(0, 96)).toBe("A1");
    expect(wellName(13, 96)).toBe("B2");
    expect(wellName(95, 96)).toBe("H12");
  });

  it("fills done wells, rings the current one, dims the rest", () => {
    const img = plateImage({ total: 4, done: 1 });
    expect(img.length).toBe(PLATE_WIDTH * PLATE_HEIGHT);
    const cell = PLATE_WIDTH / 4;
    const cy = PLATE_HEIGHT / 2;
    expect(at(img, cell / 2, cy)).toBe(255); // tube 1 centre: filled
    expect(at(img, cell * 1.5, cy)).toBe(0); // tube 2 centre: open ring
    expect(
      Math.max(...img.subarray(0, PLATE_WIDTH * PLATE_HEIGHT).filter((_, i) => i % PLATE_WIDTH > cell * 2)),
    ).toBe(90);
  });
});
