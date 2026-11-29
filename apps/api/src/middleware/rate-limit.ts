// Spend and abuse limits for the public API. The server holds the model and Notion keys,
// so every route that reaches one of them is capped per client per minute and in total per day.
// Counters live in memory: a restart resets them, which only ever loosens a cap for one day.

import { createHash } from "node:crypto";
import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context, MiddlewareHandler } from "hono";

export type Route = "parse" | "notion_read" | "run_log" | "voice" | "photo";

/** Calls per UTC day across all clients. Model calls are the paid ones. */
export const DAILY_CAPS: Record<Route, number> = {
  parse: 300,
  notion_read: 300,
  run_log: 100,
  voice: 300,
  photo: 40,
};

/**
 * Calls per UTC day for one user's own Notion connection. Their own token pays Notion, so they do not
 * draw on the lab's caps, and one user cannot use up the day for everyone else.
 */
export const DAILY_PER_CONNECTION: Partial<Record<Route, number>> = { notion_read: 100, run_log: 50 };
/** Connections counted per day before new ones are refused; bounds memory. */
const MAX_CONNECTIONS = 10_000;

/** Calls per client per rolling minute, any route. */
export const PER_MINUTE = 30;

export class Limits {
  private day = "";
  private used = new Map<Route, number>();
  private recent = new Map<string, number[]>();
  private perKey = new Map<string, number>();

  constructor(
    private readonly caps: Record<Route, number> = DAILY_CAPS,
    private readonly perMinute = PER_MINUTE,
    private readonly perConnection: Partial<Record<Route, number>> = DAILY_PER_CONNECTION,
  ) {}

  /** True when this client may make one more call now. Records the call. */
  allowClient(client: string, now: number): boolean {
    const since = now - 60_000;
    const times = (this.recent.get(client) ?? []).filter((t) => t > since);
    if (times.length >= this.perMinute) {
      this.recent.set(client, times);
      return false;
    }
    times.push(now);
    this.recent.set(client, times);
    if (this.recent.size > 10_000) this.prune(since);
    return true;
  }

  /** True when the route still has room today. Records the call. */
  takeDaily(route: Route, now: number): boolean {
    this.rollDay(now);
    const count = this.used.get(route) ?? 0;
    if (count >= this.caps[route]) return false;
    this.used.set(route, count + 1);
    return true;
  }

  /**
   * True when this connection still has room today on the route. `key` is the sealed connection;
   * only its hash is kept.
   */
  takeDailyFor(route: Route, key: string, now: number): boolean {
    this.rollDay(now);
    const cap = this.perConnection[route];
    if (cap === undefined) return this.takeDaily(route, now);
    const id = `${route}:${createHash("sha256").update(key).digest("base64url")}`;
    const count = this.perKey.get(id) ?? 0;
    if (count >= cap || (count === 0 && this.perKey.size >= MAX_CONNECTIONS)) return false;
    this.perKey.set(id, count + 1);
    return true;
  }

  private rollDay(now: number): void {
    const day = new Date(now).toISOString().slice(0, 10);
    if (day !== this.day) {
      this.day = day;
      this.used.clear();
      this.perKey.clear();
    }
  }

  private prune(since: number): void {
    for (const [client, times] of this.recent) {
      if (!times.some((t) => t > since)) this.recent.delete(client);
    }
  }
}

/**
 * nginx overwrites X-Real-IP with the peer address. Without the header the socket address is used, so
 * callers never share one bucket; "local" is left only when neither is known (tests).
 */
function clientOf(c: Context): string {
  const header = c.req.header("x-real-ip")?.trim();
  if (header) return header;
  try {
    return getConnInfo(c).remote.address ?? "local";
  } catch {
    return "local";
  }
}

/** Refuses a client past its per-minute POST budget with a plain 429. */
export function perClientLimit(limits: Limits, now: () => number): MiddlewareHandler {
  return async (c, next) => {
    if (c.req.method === "POST" && !limits.allowClient(clientOf(c), now())) {
      return c.json({ error: "Too many requests. Wait a minute and try again." }, 429);
    }
    await next();
  };
}
