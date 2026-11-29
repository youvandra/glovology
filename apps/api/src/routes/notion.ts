// Notion: "Connect Notion" (sign in, pick pages), read a protocol page, write a run log page.
//
// A phone that connected sends its sealed connection in X-Notion-Connection and reaches only the
// pages its user picked in Notion. A phone with no connection falls back to the lab server's token,
// which needs the lab code (see middleware/lab-code.ts).

import type { Context } from "hono";
import { Hono } from "hono";
import { firstIssue, runSchema } from "../schemas";
import type { NotionAuth } from "../services/notion";
import { NotionOAuthFailed } from "../services/notion-oauth";
import type { RouteContext } from "./context";

export const CONNECTION_HEADER = "x-notion-connection";

/** What a sealed connection holds. `v` lets a later format refuse an old blob cleanly. */
type Connection = { v: 1; t: string; w: string };
type State = { p: string; e: number };

const PAIR = /^[a-f0-9]{32}$/;
const STATE_TTL_MS = 10 * 60_000;

/** A short page for the browser tab that finished signing in. `back` sends it on to the app. */
function page(c: Context, title: string, body: string, status: 200 | 400 | 503 = 200, back = false) {
  const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
  return c.html(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
      `<title>${esc(title)}</title><body style="font:16px system-ui;background:#06100a;color:#d7f5df;padding:32px;max-width:520px">` +
      (back ? `<meta http-equiv="refresh" content="2;url=/#/">` : "") +
      `<h1 style="font-size:22px">${esc(title)}</h1><p>${esc(body)}</p>` +
      `<p><a href="/#/" style="color:#5dff8f">Back to Glovology</a></p></body>`,
    status,
  );
}

export function notionRoutes({ deps, daily }: RouteContext) {
  const connect = deps.notionConnect;

  /** undefined = no connection sent (lab mode); null = one was sent and is not valid. */
  const authOf = (c: Context): NotionAuth | null => {
    const blob = c.req.header(CONNECTION_HEADER);
    if (!blob) return undefined;
    const conn = connect?.sealer.open<Connection>(blob);
    return conn?.v === 1 && conn.t ? { token: conn.t } : null;
  };
  const refused = (c: Context) =>
    c.json({ error: "This Notion connection is no longer valid. Connect Notion again in Setup." }, 401);

  return new Hono()
    .get("/notion/connect", (c) => {
      if (!connect) return page(c, "Notion is off", "This server has no Notion integration set.", 503);
      const pair = c.req.query("pair") ?? "";
      if (!PAIR.test(pair))
        return page(c, "Link not valid", "Open Connect Notion from Glovology again.", 400);
      const state = connect.sealer.seal({ p: pair, e: deps.now() + STATE_TTL_MS } satisfies State);
      return c.redirect(connect.oauth.authorizeUrl(state), 302);
    })
    .get("/notion/callback", async (c) => {
      if (!connect) return page(c, "Notion is off", "This server has no Notion integration set.", 503);
      const state = connect.sealer.open<State>(c.req.query("state") ?? "");
      if (!state || state.e < deps.now() || !PAIR.test(state.p)) {
        return page(c, "Link expired", "Open Connect Notion from Glovology again.", 400, true);
      }
      const code = c.req.query("code");
      if (!code)
        return page(
          c,
          "Notion was not connected",
          "Nothing changed. Taking you back to Glovology.",
          400,
          true,
        );
      try {
        const grant = await connect.oauth.exchange(code);
        const connection = connect.sealer.seal({
          v: 1,
          t: grant.accessToken,
          w: grant.workspaceName,
        } satisfies Connection);
        connect.pairs.put(state.p, { connection, workspace: grant.workspaceName }, deps.now());
        return page(
          c,
          "Notion connected",
          `Glovology can now use the pages you picked in ${grant.workspaceName}. Taking you back to Glovology.`,
          200,
          true,
        );
      } catch (err) {
        if (err instanceof NotionOAuthFailed) return page(c, "Notion was not connected", err.message, 503);
        throw err;
      }
    })
    .get("/notion/pair/:pair", (c) => {
      const pair = c.req.param("pair");
      if (!connect || !PAIR.test(pair)) return c.json({ error: "That sign-in is not valid." }, 400);
      const found = connect.pairs.take(pair, deps.now());
      return found ? c.json(found) : c.json({ pending: true }, 404);
    })
    .post("/notion/protocol", async (c) => {
      const auth = authOf(c);
      if (auth === null) return refused(c);
      const body = await c.req.json<{ url?: string }>().catch(() => ({}) as { url?: string });
      if (!body.url) return c.json({ error: "Paste a Notion page link first." }, 400);
      daily(
        "notion_read",
        "Notion imports are paused until tomorrow. Paste the protocol text instead.",
        auth ? c.req.header(CONNECTION_HEADER) : undefined,
      );
      return c.json(await deps.readProtocol(body.url, auth));
    })
    .post("/notion/run-log", async (c) => {
      const auth = authOf(c);
      if (auth === null) return refused(c);
      const parsed = runSchema.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) return c.json({ error: firstIssue(parsed.error) }, 400);
      daily(
        "run_log",
        "Run logs are paused until tomorrow; the record stays on the phone.",
        auth ? c.req.header(CONNECTION_HEADER) : undefined,
      );
      return c.json(await deps.writeRunLog(parsed.data, auth));
    });
}
