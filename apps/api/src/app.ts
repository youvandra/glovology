// HTTP routes. Secrets stay here; the glasses page and the phone page only call these.

import { timingSafeEqual } from "node:crypto";
import { labelSeconds } from "@app/core/alert";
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
import { firstIssue, heldTimerSchema, runSchema, timerAlertSchema } from "./schemas";
import { readTakePress, sendAlert, TelegramUnavailable, telegram } from "./telegram";
import { TimerBoard, TimerLimit } from "./timers";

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
  sendAlert: typeof sendAlert;
  transcribe: typeof transcribe;
  readPhoto: typeof readPhoto;
  board: Pick<TimerBoard, "start" | "forRun" | "take">;
  answerPress: (callbackId: string, text: string) => Promise<void>;
  telegram: { chatId: string | undefined; webhookSecret: string | undefined; ready: boolean };
  /** The lab's join code; undefined keeps the Telegram and Notion routes closed. */
  labCode: string | undefined;
};

/** Routes that post into the lab's Telegram group, touch its Notion, or spend on voice and photos. */
const LAB_ONLY = ["/api/alert", "/api/timers", "/api/notion/", "/api/voice", "/api/photo"];
const MIN_LAB_CODE = 8;

/** Constant-time match, so the code cannot be guessed a character at a time. */
export function labCodeMatches(expected: string | undefined, given: string | undefined): boolean {
  if (!expected || expected.length < MIN_LAB_CODE || !given) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given.trim());
  return a.length === b.length && timingSafeEqual(a, b);
}

export function defaultDeps(): Deps {
  const board = new TimerBoard(telegram, env.timerStore);
  board.load();
  return {
    complete,
    readProtocol,
    writeRunLog,
    sendAlert,
    transcribe,
    readPhoto,
    board,
    answerPress: telegram.answer,
    telegram: {
      chatId: env.telegram.chatId,
      webhookSecret: env.telegram.webhookSecret,
      ready: Boolean(env.telegram.token && env.telegram.chatId),
    },
    labCode: env.labCode,
  };
}

class DailyCapReached extends Error {}

/** nginx overwrites X-Real-IP with the peer address; local calls have none. */
const clientOf = (header: string | undefined) => header?.trim() || "local";

function isKnown(err: unknown): err is Error {
  return (
    err instanceof LlmUnavailable ||
    err instanceof NotionUnavailable ||
    err instanceof TelegramUnavailable ||
    err instanceof MediaUnavailable ||
    err instanceof ParseError ||
    err instanceof TimerLimit ||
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
    // Telegram's webhook carries its own secret and comes from Telegram's few shared addresses.
    const webhook = c.req.path === "/api/telegram/webhook";
    if (
      c.req.method === "POST" &&
      !webhook &&
      !limits.allowClient(clientOf(c.req.header("x-real-ip")), now())
    ) {
      return c.json({ error: "Too many requests. Wait a minute and try again." }, 429);
    }
    await nextHandler();
  });

  // Telegram and Notion belong to one lab: only its phones, which know the join code, may use them.
  // Reading who took a timer stays open (a run id is unguessable and the answer is only a name).
  app.use("/api/*", async (c, nextHandler) => {
    const guarded = c.req.method === "POST" && LAB_ONLY.some((p) => c.req.path.startsWith(p));
    if (guarded && !labCodeMatches(deps.labCode, c.req.header("x-lab-code"))) {
      const error = deps.labCode
        ? "Enter the lab code in Setup to use Telegram, Notion, voice notes and photos."
        : "The server has no lab code set, so Telegram, Notion, voice notes and photos are off.";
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
    // Who took each timer comes from the server's own record of the Telegram button, never the phone.
    const takes = deps.board
      .forRun(run.id)
      .flatMap((t) =>
        t.taker ? [{ stepIndex: t.stepNumber - 1, label: t.label, name: t.taker.name, at: t.taker.at }] : [],
      );
    return c.json(await deps.writeRunLog({ ...run, takes }));
  });

  app.post("/api/alert", async (c) => {
    const parsed = timerAlertSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: firstIssue(parsed.error) }, 400);
    daily("alert", "Telegram alerts are paused until tomorrow.");
    await deps.sendAlert(parsed.data);
    return c.json({ ok: true });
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

  // The server holds the timer and sends its alerts, so they arrive with the phone locked.
  app.post("/api/timers", async (c) => {
    if (!deps.telegram.ready) return c.json({ error: "Telegram is not connected yet." }, 503);
    const parsed = heldTimerSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: firstIssue(parsed.error) }, 400);
    const { runId, timerKey, ...alert } = parsed.data;
    const seconds = labelSeconds(alert.timerLabel);
    if (seconds === null || seconds < 1) return c.json({ error: "The timer label must be a duration." }, 400);
    daily("alert", "Telegram alerts are paused until tomorrow.");
    return c.json(deps.board.start(runId, timerKey, alert, seconds));
  });

  app.get("/api/timers/:runId", (c) => {
    const runId = c.req.param("runId");
    if (!/^[A-Za-z0-9-]{8,100}$/.test(runId)) return c.json({ error: "That run id is not valid." }, 400);
    return c.json({ timers: deps.board.forRun(runId) });
  });

  // Telegram calls this when a teammate presses "I've Got It".
  app.post("/api/telegram/webhook", async (c) => {
    const secret = deps.telegram.webhookSecret;
    if (!secret || c.req.header("x-telegram-bot-api-secret-token") !== secret) {
      return c.json({ error: "Not allowed." }, 403);
    }
    const press = readTakePress(await c.req.json().catch(() => null), deps.telegram.chatId, now());
    if (!press) return c.json({ ok: true });
    const result = await deps.board.take(press.timerId, press.taker);
    const reply = !result
      ? "That timer is no longer running."
      : result.taken
        ? "Thanks, the scientist sees you have it."
        : `${result.by} already has this one.`;
    await deps.answerPress(press.callbackId, reply).catch(() => {});
    return c.json({ ok: true });
  });

  return app;
}
