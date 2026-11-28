// The tube or well map drawn on the lens during an "each tube" step. One circle per sample: filled
// once its tap is in, a bright ring on the one to do now, a dim ring for the rest. The bytes are
// SDK raw Gray8 (one byte per pixel, row by row), so the glasses, the simulator and the phone
// preview all draw the same pixels.

import { PLATE_COLS } from "@app/core/scale";

export type Plate = { total: number; done: number };

/** The image container: right half of the step slot, the largest size the SDK allows. */
export const PLATE_WIDTH = 288;
export const PLATE_HEIGHT = 144;

const BRIGHT = 255;
const DIM = 90;

export function plateLayout(total: number): { cols: number; rows: number } {
  const cols = Math.min(Math.max(total, 1), PLATE_COLS);
  return { cols, rows: Math.max(1, Math.ceil(total / cols)) };
}

export function plateImage(plate: Plate): Uint8Array {
  const pixels = new Uint8Array(PLATE_WIDTH * PLATE_HEIGHT);
  const { cols, rows } = plateLayout(plate.total);
  const cellW = PLATE_WIDTH / cols;
  const cellH = PLATE_HEIGHT / rows;
  const radius = Math.max(2, Math.min(cellW, cellH) / 2 - 2);
  for (let i = 0; i < plate.total; i++) {
    const cx = (i % cols) * cellW + cellW / 2;
    const cy = Math.floor(i / cols) * cellH + cellH / 2;
    if (i < plate.done) disc(pixels, cx, cy, -1, radius, BRIGHT);
    else if (i === plate.done) disc(pixels, cx, cy, radius - 2.5, radius, BRIGHT);
    else disc(pixels, cx, cy, radius - 1.2, radius, DIM);
  }
  return pixels;
}

/** Paints the ring between `inner` and `outer` (a full disc when inner <= 0). */
function disc(pixels: Uint8Array, cx: number, cy: number, inner: number, outer: number, value: number) {
  const x0 = Math.max(0, Math.floor(cx - outer));
  const x1 = Math.min(PLATE_WIDTH - 1, Math.ceil(cx + outer));
  const y0 = Math.max(0, Math.floor(cy - outer));
  const y1 = Math.min(PLATE_HEIGHT - 1, Math.ceil(cy + outer));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d <= outer && d > inner) pixels[y * PLATE_WIDTH + x] = value;
    }
  }
}
