// Hides the lens while the wearer looks down at the bench. The SDK reports IMU x/y/z without
// documenting the axes, so this never assumes one: it learns the head-up direction from the first
// samples and hides when the head turns far enough away from it. A tap re-learns it.

const BASELINE_SAMPLES = 5;
/** Degrees away from head-up before the lens hides. */
export const HIDE_AT_DEG = 25;
/** Degrees back toward head-up before the lens shows again (hysteresis, so it does not flicker). */
export const SHOW_AT_DEG = 15;
/** Consecutive samples past a threshold before the state flips. */
const CONFIRM_SAMPLES = 2;

export type Vec = { x: number; y: number; z: number };

const norm = (v: Vec) => Math.hypot(v.x, v.y, v.z);

export function angleDeg(a: Vec, b: Vec): number {
  const n = norm(a) * norm(b);
  if (n === 0) return 0;
  const cos = Math.min(1, Math.max(-1, (a.x * b.x + a.y * b.y + a.z * b.z) / n));
  return (Math.acos(cos) * 180) / Math.PI;
}

export class TiltDetector {
  private learning: Vec[] = [];
  private baseline: Vec | null = null;
  private streak = 0;
  hidden = false;

  /** Feeds one IMU sample; returns true when the hidden state changed. */
  feed(sample: Vec): boolean {
    if (![sample.x, sample.y, sample.z].every(Number.isFinite) || norm(sample) === 0) return false;
    if (!this.baseline) {
      this.learning.push(sample);
      if (this.learning.length >= BASELINE_SAMPLES) {
        const sum = this.learning.reduce((s, v) => ({ x: s.x + v.x, y: s.y + v.y, z: s.z + v.z }));
        this.baseline = {
          x: sum.x / this.learning.length,
          y: sum.y / this.learning.length,
          z: sum.z / this.learning.length,
        };
      }
      return false;
    }
    const angle = angleDeg(this.baseline, sample);
    const crossing = this.hidden ? angle < SHOW_AT_DEG : angle > HIDE_AT_DEG;
    this.streak = crossing ? this.streak + 1 : 0;
    if (this.streak < CONFIRM_SAMPLES) return false;
    this.streak = 0;
    this.hidden = !this.hidden;
    return true;
  }

  /** Shows the lens and learns head-up again from the next samples. */
  reset(): void {
    this.learning = [];
    this.baseline = null;
    this.streak = 0;
    this.hidden = false;
  }
}
