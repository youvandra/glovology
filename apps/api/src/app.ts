// HTTP routes. Secrets stay here; the glasses page and the phone page only call these.

import { timingSafeEqual } from "node:crypto";
import { canStart, guardProtocol } from "@app/core/guard";
import {
  PARSE_SYSTEM_PROMPT,
  ParseError,
  parseUserPrompt,
  readDraftSteps,
  splitProtocol,
} from "@app/core/parse";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { env } from "./env";
import { Limits, type Route } from "./limits";
import { complete, LlmUnavailable } from "./llm";
import { MediaUnavailable, readPhoto, transcribe } from "./media";
import { NotionUnavailable, readProtocol, writeRunLog } from "./notion";
import { firstIssue, runSchema } from "./schemas";

const MAX_PROTOCOL_CHARS = 30_000;

/** Glasses audio is 16 kHz, 16-bit mono: 32,000 bytes a second after the 44-byte WAV header. */
const WAV_HEADER = 44;
const WAV_BYTES_PER_SECOND = 32_000;
export const MAX_VOICE_SECONDS = 15;
const MIN_VOICE_SECONDS = 0.4;
/** A phone photo resized to about 1600 px as JPEG, base64 in JSON. */
const MAX_PHOTO_CHARS = 3_000_000;
const PHOTO_DATA_URL = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;

/** Routes with their own, larger body limit. */
const MEDIA_LIMITS: Record<string, number> = {
  "/api/voice": WAV_HEADER + WAV_BYTES_PER_SECOND * MAX_VOICE_SECONDS,
  "/api/photo": MAX_PHOTO_CHARS + 1_000,
};

type Deps = {
  complete: typeof complete;
  readProtocol: typeof readProtocol;
  writeRunLog: typeof writeRunLog;
  transcribe: typeof transcribe;
  readPhoto: typeof readPhoto;
  /** The lab's join code; undefined keeps the Notion, voice and photo routes closed. */
  labCode: string | undefined;
};

/** Routes that touch the lab's Notion or spend on voice notes and photos. */
const LAB_ONLY = ["/api/notion/", "/api/voice", "/api/photo"];
const MIN_LAB_CODE = 8;

/** Constant-time match, so the code cannot be guessed a character at a time. */
export function labCodeMatches(expected: string | undefined, given: string | undefined): boolean {
  if (!expected || expected.length < MIN_LAB_CODE || !given) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given.trim());
  return a.length === b.length && timingSafeEqual(a, b);
}

export function defaultDeps(): Deps {
  return { complete, readProtocol, writeRunLog, transcribe, readPhoto, labCode: env.labCode };
}

class DailyCapReached extends Error {}

/** nginx overwrites X-Real-IP with the peer address; local calls have none. */
const clientOf = (header: string | undefined) => header?.trim() || "local";

function isKnown(err: unknown): err is Error {
  return (
    err instanceof LlmUnavailable ||
    err instanceof NotionUnavailable ||
    err instanceof MediaUnavailable ||
    err instanceof ParseError ||
    err instanceof DailyCapReached
  );
}

export function createApp(deps: Deps = defaultDeps(), limits = new Limits(), now = () => Date.now()) {
  const app = new Hono();

  const daily = (route: Route, message: string) => {
    if (!limits.takeDaily(route, now())) throw new DailyCapReached(message);
  };

  // The packaged app runs from the Even host, whose origin varies; no cookies are used, so any
  // origin may call and the caps below carry the protection.
  app.use(
    "/api/*",
    cors({ origin: "*", allowMethods: ["GET", "POST"], allowHeaders: ["content-type", "x-lab-code"] }),
  );
  const tooLarge = bodyLimit({
    maxSize: 200 * 1024,
    onError: (c) => c.json({ error: "That request is too large." }, 413),
  });
  const mediaLimits = Object.fromEntries(
    Object.entries(MEDIA_LIMITS).map(([path, maxSize]) => [
      path,
      bodyLimit({ maxSize, onError: (c) => c.json({ error: "That recording or photo is too large." }, 413) }),
    ]),
  );
  app.use("/api/*", (c, nextHandler) => (mediaLimits[c.req.path] ?? tooLarge)(c, nextHandler));
  app.use("/api/*", async (c, nextHandler) => {
    if (c.req.method === "POST" && !limits.allowClient(clientOf(c.req.header("x-real-ip")), now())) {
      return c.json({ error: "Too many requests. Wait a minute and try again." }, 429);
    }
    await nextHandler();
  });

  // Notion and the paid voice and photo models belong to one lab: only its phones, which know the
  // join code, may use them.
  app.use("/api/*", async (c, nextHandler) => {
    const guarded = c.req.method === "POST" && LAB_ONLY.some((p) => c.req.path.startsWith(p));
    if (guarded && !labCodeMatches(deps.labCode, c.req.header("x-lab-code"))) {
      const error = deps.labCode
        ? "Enter the lab code in Setup to use Notion, voice notes and photos."
        : "The server has no lab code set, so Notion, voice notes and photos are off.";
      return c.json({ error }, 403);
    }
    await nextHandler();
  });

  app.onError((err, c) => {
    if (isKnown(err)) return c.json({ error: err.message }, 503);
    console.error(err);
    return c.json({ error: "Something went wrong on the server." }, 500);
  });

  app.get("/api/health", (c) => c.json({ ok: true }));

  app.post("/api/parse", async (c) => {
    const body = await c.req.json<{ text?: string }>();
    const text = (body.text ?? "").trim();
    if (text === "") return c.json({ error: "Paste a protocol first." }, 400);
    if (text.length > MAX_PROTOCOL_CHARS)
      return c.json({ error: "That protocol is too long for one run." }, 400);

    let mode: "model" | "offline" = "model";
    let note: string | undefined;
    let drafts: ReturnType<typeof splitProtocol>;
    try {
      daily("parse", "The model's daily limit is used up, so the protocol was split line by line.");
      drafts = readDraftSteps(await deps.complete(PARSE_SYSTEM_PROMPT, parseUserPrompt(text)));
    } catch (err) {
      if (!isKnown(err)) throw err;
      mode = "offline";
      note = err.message;
      drafts = splitProtocol(text);
    }
    const steps = guardProtocol(drafts, text);
    return c.json({ mode, note, steps, canStart: canStart(steps) });
  });

  app.post("/api/notion/protocol", async (c) => {
    const body = await c.req.json<{ url?: string }>();
    daily("notion_read", "Notion imports are paused until tomorrow. Paste the protocol text instead.");
    return c.json(await deps.readProtocol(body.url ?? ""));
  });

  app.post("/api/notion/run-log", async (c) => {
    const parsed = runSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: firstIssue(parsed.error) }, 400);
    const run = parsed.data;
    daily("run_log", "Run logs are paused until tomorrow; the record stays on the phone.");
    return c.json(await deps.writeRunLog(run));
  });

  // A voice note held on the glasses: WAV in, text out. The text becomes a note, never a step.
  app.post("/api/voice", async (c) => {
    const wav = new Uint8Array(await c.req.arrayBuffer());
    const riff = new TextDecoder().decode(wav.subarray(0, 4)) === "RIFF";
    const seconds = (wav.length - WAV_HEADER) / WAV_BYTES_PER_SECOND;
    if (!riff) return c.json({ error: "Send the recording as WAV." }, 400);
    if (seconds < MIN_VOICE_SECONDS) return c.json({ error: "That recording is too short." }, 400);
    daily("voice", "Voice notes are paused until tomorrow. The hold still flags the step.");
    return c.json({ text: await deps.transcribe(wav) });
  });

  // A photo of a printed protocol: the text comes back for the scientist to check against the
  // paper, and only then goes through /api/parse and the guard like pasted text.
  app.post("/api/photo", async (c) => {
    const body = await c.req.json<{ image?: string }>().catch(() => ({}) as { image?: string });
    const image = body.image ?? "";
    if (image.length > MAX_PHOTO_CHARS) return c.json({ error: "That photo is too large." }, 413);
    if (!PHOTO_DATA_URL.test(image)) return c.json({ error: "Send the photo as a JPEG, PNG or WebP." }, 400);
    daily("photo", "Photo import is paused until tomorrow. Paste the text instead.");
    const text = await deps.readPhoto(image);
    if (text.length > MAX_PROTOCOL_CHARS)
      return c.json({ error: "That page has too much text for one run." }, 400);
    return c.json({ text });
  });

  return app;
}
