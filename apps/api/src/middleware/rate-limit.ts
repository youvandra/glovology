// Spend and abuse limits for the public API. The server holds the model and Notion keys,
// so every route that reaches one of them is capped per client per minute and in total per day.
// Counters live in memory: a restart resets them, which only ever loosens a cap for one day.

import type { MiddlewareHandler } from "hono";

export type Route = "parse" | "notion_read" | "run_log" | "voice" | "photo";

/** Calls per UTC day across all clients. Model calls are the paid ones. */
export const DAILY_CAPS: Record<Route, number> = {
  parse: 300,
  notion_read: 300,
  run_log: 100,
  voice: 300,
  photo: 40,
};

/** Calls per client per rolling minute, any route. */
export const PER_MINUTE = 30;

export class Limits {
  private day = "";
  private used = new Map<Route, number>();
  private recent = new Map<string, number[]>();

  constructor(
    private readonly caps: Record<Route, number> = DAILY_CAPS,
    private readonly perMinute = PER_MINUTE,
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
    const day = new Date(now).toISOString().slice(0, 10);
    if (day !== this.day) {
      this.day = day;
      this.used.clear();
    }
    const count = this.used.get(route) ?? 0;
    if (count >= this.caps[route]) return false;
    this.used.set(route, count + 1);
    return true;
  }

  private prune(since: number): void {
    for (const [client, times] of this.recent) {
      if (!times.some((t) => t > since)) this.recent.delete(client);
    }
  }
}

/** nginx overwrites X-Real-IP with the peer address; local calls have none. */
const clientOf = (header: string | undefined) => header?.trim() || "local";

/** Refuses a client past its per-minute POST budget with a plain 429. */
export function perClientLimit(limits: Limits, now: () => number): MiddlewareHandler {
  return async (c, next) => {
    if (c.req.method === "POST" && !limits.allowClient(clientOf(c.req.header("x-real-ip")), now())) {
      return c.json({ error: "Too many requests. Wait a minute and try again." }, 429);
    }
    await next();
  };
}
