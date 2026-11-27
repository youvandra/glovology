// HTTP routes. Secrets stay here; the glasses page and the phone page only call these.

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
import { Limits, type Route } from "./limits";
import { complete, LlmUnavailable } from "./llm";
import { NotionUnavailable, readProtocol, writeRunLog } from "./notion";
import { firstIssue, runSchema, timerAlertSchema } from "./schemas";
import { sendAlert, TelegramUnavailable } from "./telegram";

const MAX_PROTOCOL_CHARS = 30_000;

type Deps = {
  complete: typeof complete;
  readProtocol: typeof readProtocol;
  writeRunLog: typeof writeRunLog;
  sendAlert: typeof sendAlert;
};

const defaults: Deps = { complete, readProtocol, writeRunLog, sendAlert };

class DailyCapReached extends Error {}

/** nginx overwrites X-Real-IP with the peer address; local calls have none. */
const clientOf = (header: string | undefined) => header?.trim() || "local";

function isKnown(err: unknown): err is Error {
  return (
    err instanceof LlmUnavailable ||
    err instanceof NotionUnavailable ||
    err instanceof TelegramUnavailable ||
    err instanceof ParseError ||
    err instanceof DailyCapReached
  );
}

export function createApp(deps: Deps = defaults, limits = new Limits(), now = () => Date.now()) {
  const app = new Hono();

  const daily = (route: Route, message: string) => {
    if (!limits.takeDaily(route, now())) throw new DailyCapReached(message);
  };

  // The packaged app runs from the Even host, whose origin varies; no cookies are used, so any
  // origin may call and the caps below carry the protection.
  app.use("/api/*", cors({ origin: "*", allowMethods: ["GET", "POST"], allowHeaders: ["content-type"] }));
  app.use(
    "/api/*",
    bodyLimit({ maxSize: 200 * 1024, onError: (c) => c.json({ error: "That request is too large." }, 413) }),
  );
  app.use("/api/*", async (c, nextHandler) => {
    if (c.req.method === "POST" && !limits.allowClient(clientOf(c.req.header("x-real-ip")), now())) {
      return c.json({ error: "Too many requests. Wait a minute and try again." }, 429);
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

  app.post("/api/alert", async (c) => {
    const parsed = timerAlertSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: firstIssue(parsed.error) }, 400);
    daily("alert", "Telegram alerts are paused until tomorrow.");
    await deps.sendAlert(parsed.data);
    return c.json({ ok: true });
  });

  return app;
}
