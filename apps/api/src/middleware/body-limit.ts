// Request size caps: 200 KB for JSON routes, more for a voice recording or a protocol photo.

import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { MAX_PHOTO_CHARS, MAX_VOICE_BYTES } from "../routes/media";

const JSON_LIMIT = 200 * 1024;

/** Routes with their own, larger body limit. */
const MEDIA_LIMITS: Record<string, number> = {
  "/api/voice": MAX_VOICE_BYTES,
  "/api/photo": MAX_PHOTO_CHARS + 1_000,
};

export function bodyLimits(): MiddlewareHandler {
  const json = bodyLimit({
    maxSize: JSON_LIMIT,
    onError: (c) => c.json({ error: "That request is too large." }, 413),
  });
  const media = Object.fromEntries(
    Object.entries(MEDIA_LIMITS).map(([path, maxSize]) => [
      path,
      bodyLimit({ maxSize, onError: (c) => c.json({ error: "That recording or photo is too large." }, 413) }),
    ]),
  );
  return (c, next) => (media[c.req.path] ?? json)(c, next);
}
