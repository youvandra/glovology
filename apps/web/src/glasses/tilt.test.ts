import { describe, expect, it } from "vitest";
import { angleDeg, TiltDetector, type Vec } from "./tilt";

const deg = (d: number): Vec => {
  const r = (d * Math.PI) / 180;
  return { x: 0, y: Math.cos(r), z: Math.sin(r) };
};

function feedAll(t: TiltDetector, samples: Vec[]): boolean[] {
  return samples.map((s) => t.feed(s));
}

describe("TiltDetector", () => {
  it("measures the angle between two directions", () => {
    expect(angleDeg(deg(0), deg(30))).toBeCloseTo(30);
    expect(angleDeg({ x: 0, y: 0, z: 0 }, deg(30))).toBe(0);
  });

  it("learns head-up, hides past 25 degrees and shows again under 15", () => {
    const t = new TiltDetector();
    feedAll(t, Array(5).fill(deg(0)));
    expect(t.hidden).toBe(false);
    feedAll(t, [deg(40), deg(40)]);
    expect(t.hidden).toBe(true);
    feedAll(t, [deg(20), deg(20), deg(20)]);
    expect(t.hidden).toBe(true);
    feedAll(t, [deg(5), deg(5)]);
    expect(t.hidden).toBe(false);
  });

  it("ignores a single jolt and empty samples", () => {
    const t = new TiltDetector();
    feedAll(t, Array(5).fill(deg(0)));
    feedAll(t, [deg(60), deg(0), { x: 0, y: 0, z: 0 }, { x: Number.NaN, y: 1, z: 0 }]);
    expect(t.hidden).toBe(false);
  });

  it("works whatever the baseline direction is, and reset re-learns it", () => {
    const t = new TiltDetector();
    feedAll(t, Array(5).fill(deg(70)));
    feedAll(t, [deg(70), deg(75)]);
    expect(t.hidden).toBe(false);
    feedAll(t, [deg(110), deg(110)]);
    expect(t.hidden).toBe(true);
    t.reset();
    expect(t.hidden).toBe(false);
    feedAll(t, Array(5).fill(deg(110)));
    feedAll(t, [deg(110), deg(110)]);
    expect(t.hidden).toBe(false);
  });
});
