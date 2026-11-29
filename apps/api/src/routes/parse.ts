// Protocol text in, guarded steps out. The model drafts; the guard decides; with no model (no key,
// cap reached, unreadable reply) the line splitter drafts and the same guard runs.

import { canStart, guardProtocol } from "@app/core/guard";
import { PARSE_SYSTEM_PROMPT, parseUserPrompt, readDraftSteps, splitProtocol } from "@app/core/parse";
import { Hono } from "hono";
import { isKnown } from "../middleware/errors";
import { MAX_PROTOCOL_CHARS, type RouteContext } from "./context";

export function parseRoutes({ deps, daily }: RouteContext) {
  return new Hono().post("/parse", async (c) => {
    const body = await c.req.json<{ text?: string }>().catch(() => ({}) as { text?: string });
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
}
