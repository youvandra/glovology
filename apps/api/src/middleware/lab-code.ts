// The lab server's own Notion token and the paid voice and photo models belong to one lab: only its
// phones, which know the join code, may use them. A phone that connected its own Notion reaches
// only its own pages and needs no code. Parsing stays open so the sample run works for anyone.

import { timingSafeEqual } from "node:crypto";
import type { MiddlewareHandler } from "hono";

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

/** With no code set on the server, the lab routes stay closed. */
export function labCode(expected: string | undefined): MiddlewareHandler {
  return async (c, next) => {
    const ownNotion = c.req.path.startsWith("/api/notion/") && Boolean(c.req.header("x-notion-connection"));
    const guarded = c.req.method === "POST" && !ownNotion && LAB_ONLY.some((p) => c.req.path.startsWith(p));
    if (guarded && !labCodeMatches(expected, c.req.header("x-lab-code"))) {
      const error = expected
        ? "Connect Notion in Setup, or enter the lab code to use the lab's Notion, voice notes and photos."
        : "The server has no lab code set, so Notion, voice notes and photos are off.";
      return c.json({ error }, 403);
    }
    await next();
  };
}
