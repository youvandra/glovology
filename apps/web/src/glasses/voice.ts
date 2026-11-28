// A voice note held on the glasses: PCM chunks from the glasses microphone while the touchpad is
// held, wrapped as WAV on release for the server's speech model. The mic is on only while held.

/** Glasses audio as the SDK delivers it: 16 kHz, signed 16-bit little-endian, mono. */
export const SAMPLE_RATE = 16_000;
const BYTES_PER_SECOND = SAMPLE_RATE * 2;
/** The server takes 15 s; a note is a sentence or two, so stop short of it. */
export const MAX_NOTE_SECONDS = 12;
/** A hold shorter than this is a plain flag, with nothing worth sending. */
export const MIN_NOTE_SECONDS = 0.6;

export class VoiceClip {
  private chunks: Uint8Array[] = [];
  private bytes = 0;

  /** Adds a chunk until the clip is full. Returns false once full. */
  add(chunk: Uint8Array): boolean {
    const room = MAX_NOTE_SECONDS * BYTES_PER_SECOND - this.bytes;
    if (room <= 0) return false;
    const part = chunk.length > room ? chunk.subarray(0, room) : chunk;
    this.chunks.push(part);
    this.bytes += part.length;
    return this.bytes < MAX_NOTE_SECONDS * BYTES_PER_SECOND;
  }

  get seconds(): number {
    return this.bytes / BYTES_PER_SECOND;
  }

  /** The clip as a WAV file, or null when it is too short to be a note. */
  toWav(): Uint8Array<ArrayBuffer> | null {
    if (this.seconds < MIN_NOTE_SECONDS) return null;
    const out = new Uint8Array(44 + this.bytes);
    const view = new DataView(out.buffer);
    const ascii = (at: number, text: string) => {
      for (let i = 0; i < text.length; i++) out[at + i] = text.charCodeAt(i);
    };
    ascii(0, "RIFF");
    view.setUint32(4, 36 + this.bytes, true);
    ascii(8, "WAVE");
    ascii(12, "fmt ");
    view.setUint32(16, 16, true); // fmt chunk size
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, SAMPLE_RATE, true);
    view.setUint32(28, BYTES_PER_SECOND, true);
    view.setUint16(32, 2, true); // block align
    view.setUint16(34, 16, true); // bits per sample
    ascii(36, "data");
    view.setUint32(40, this.bytes, true);
    let at = 44;
    for (const chunk of this.chunks) {
      out.set(chunk, at);
      at += chunk.length;
    }
    return out;
  }
}

/** The SDK may hand PCM over as bytes, a number array or base64, depending on the host. */
export function pcmBytes(raw: unknown): Uint8Array | null {
  if (raw instanceof Uint8Array) return raw;
  if (Array.isArray(raw)) return Uint8Array.from(raw as number[]);
  if (typeof raw === "string") {
    try {
      return Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
    } catch {
      return null;
    }
  }
  return null;
}
