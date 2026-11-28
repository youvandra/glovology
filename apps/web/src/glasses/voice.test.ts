import { describe, expect, it } from "vitest";
import { MAX_NOTE_SECONDS, pcmBytes, VoiceClip } from "./voice";

const second = () => new Uint8Array(32_000);

describe("VoiceClip", () => {
  it("wraps held audio as 16 kHz mono WAV", () => {
    const clip = new VoiceClip();
    clip.add(second());
    clip.add(second());
    const wav = clip.toWav();
    expect(wav?.length).toBe(44 + 64_000);
    const view = new DataView((wav as Uint8Array<ArrayBuffer>).buffer);
    expect(new TextDecoder().decode(wav?.subarray(0, 4))).toBe("RIFF");
    expect(view.getUint32(24, true)).toBe(16_000);
    expect(view.getUint32(40, true)).toBe(64_000);
  });

  it("treats a short hold as a plain flag", () => {
    const clip = new VoiceClip();
    clip.add(new Uint8Array(3_200));
    expect(clip.toWav()).toBeNull();
  });

  it("stops at the note limit", () => {
    const clip = new VoiceClip();
    let open = true;
    for (let i = 0; i < 20 && open; i++) open = clip.add(second());
    expect(open).toBe(false);
    expect(clip.seconds).toBe(MAX_NOTE_SECONDS);
  });

  it("reads PCM as bytes, number arrays or base64", () => {
    expect(pcmBytes([1, 2])).toEqual(new Uint8Array([1, 2]));
    expect(pcmBytes(btoa("\u0001\u0002"))).toEqual(new Uint8Array([1, 2]));
    expect(pcmBytes(42)).toBeNull();
  });
});
