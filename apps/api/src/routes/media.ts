// Voice notes and protocol photos. Neither result is trusted as a step: a voice note becomes a note,
// and a photo's text goes back to the scientist to check before /api/parse and the guard.

import { Hono } from "hono";
import { MAX_PROTOCOL_CHARS, type RouteContext } from "./context";

/** Glasses audio is 16 kHz, 16-bit mono: 32,000 bytes a second after the 44-byte WAV header. */
const WAV_HEADER = 44;
const WAV_BYTES_PER_SECOND = 32_000;
const MAX_VOICE_SECONDS = 15;
const MIN_VOICE_SECONDS = 0.4;
export const MAX_VOICE_BYTES = WAV_HEADER + WAV_BYTES_PER_SECOND * MAX_VOICE_SECONDS;
/** A phone photo resized to about 1600 px as JPEG, base64 in JSON. */
export const MAX_PHOTO_CHARS = 3_000_000;
const PHOTO_DATA_URL = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;

export function mediaRoutes({ deps, daily }: RouteContext) {
  return new Hono()
    .post("/voice", async (c) => {
      const wav = new Uint8Array(await c.req.arrayBuffer());
      const riff = new TextDecoder().decode(wav.subarray(0, 4)) === "RIFF";
      const seconds = (wav.length - WAV_HEADER) / WAV_BYTES_PER_SECOND;
      if (!riff) return c.json({ error: "Send the recording as WAV." }, 400);
      if (seconds < MIN_VOICE_SECONDS) return c.json({ error: "That recording is too short." }, 400);
      daily("voice", "Voice notes are paused until tomorrow. The hold still flags the step.");
      return c.json({ text: await deps.transcribe(wav) });
    })
    .post("/photo", async (c) => {
      const body = await c.req.json<{ image?: string }>().catch(() => ({}) as { image?: string });
      const image = body.image ?? "";
      if (image.length > MAX_PHOTO_CHARS) return c.json({ error: "That photo is too large." }, 413);
      if (!PHOTO_DATA_URL.test(image))
        return c.json({ error: "Send the photo as a JPEG, PNG or WebP." }, 400);
      daily("photo", "Photo import is paused until tomorrow. Paste the text instead.");
      const text = await deps.readPhoto(image);
      if (text.length > MAX_PROTOCOL_CHARS)
        return c.json({ error: "That page has too much text for one run." }, 400);
      return c.json({ text });
    });
}
