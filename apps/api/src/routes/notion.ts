// The lab's Notion: read a protocol page, write a run log page. Both sit behind the lab code.

import { Hono } from "hono";
import { firstIssue, runSchema } from "../schemas";
import type { RouteContext } from "./context";

export function notionRoutes({ deps, daily }: RouteContext) {
  return new Hono()
    .post("/notion/protocol", async (c) => {
      const body = await c.req.json<{ url?: string }>();
      daily("notion_read", "Notion imports are paused until tomorrow. Paste the protocol text instead.");
      return c.json(await deps.readProtocol(body.url ?? ""));
    })
    .post("/notion/run-log", async (c) => {
      const parsed = runSchema.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) return c.json({ error: firstIssue(parsed.error) }, 400);
      daily("run_log", "Run logs are paused until tomorrow; the record stays on the phone.");
      return c.json(await deps.writeRunLog(parsed.data));
    });
}
