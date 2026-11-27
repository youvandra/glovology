// HTTP routes. Secrets stay here; the glasses page and the phone page only call these.

import { canStart, guardProtocol } from "@app/core/guard";
import {
  PARSE_SYSTEM_PROMPT,
  ParseError,
  parseUserPrompt,
  readDraftSteps,
  splitProtocol,
} from "@app/core/parse";
import type { Run } from "@app/core/runner";
import { Hono } from "hono";
import { complete, LlmUnavailable } from "./llm";
import { NotionUnavailable, readProtocol, writeRunLog } from "./notion";
import { sendAlert, TelegramUnavailable } from "./telegram";

const MAX_PROTOCOL_CHARS = 30_000;

type Deps = {
  complete: typeof complete;
  readProtocol: typeof readProtocol;
  writeRunLog: typeof writeRunLog;
  sendAlert: typeof sendAlert;
};

const defaults: Deps = { complete, readProtocol, writeRunLog, sendAlert };

function isKnown(err: unknown): err is Error {
  return (
    err instanceof LlmUnavailable ||
    err instanceof NotionUnavailable ||
    err instanceof TelegramUnavailable ||
    err instanceof ParseError
  );
}

export function createApp(deps: Deps = defaults) {
  const app = new Hono();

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
    return c.json(await deps.readProtocol(body.url ?? ""));
  });

  app.post("/api/notion/run-log", async (c) => {
    const run = await c.req.json<Run>();
    return c.json(await deps.writeRunLog(run));
  });

  app.post("/api/alert", async (c) => {
    const body = await c.req.json<{ text?: string }>();
    const text = (body.text ?? "").trim().slice(0, 500);
    if (text === "") return c.json({ error: "Nothing to send." }, 400);
    await deps.sendAlert(text);
    return c.json({ ok: true });
  });

  return app;
}
