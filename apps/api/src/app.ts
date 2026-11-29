// The API: middleware in order (CORS, body size, per-client rate, lab code), then the routes.
// Secrets stay on this server; the glasses page and the phone page only call these routes.

import { Hono } from "hono";
import { cors } from "hono/cors";
import { env } from "./env";
import { bodyLimits } from "./middleware/body-limit";
import { DailyCapReached, onError } from "./middleware/errors";
import { labCode } from "./middleware/lab-code";
import { Limits, perClientLimit, type Route } from "./middleware/rate-limit";
import type { Deps } from "./routes/context";
import { mediaRoutes } from "./routes/media";
import { notionRoutes } from "./routes/notion";
import { parseRoutes } from "./routes/parse";
import { complete } from "./services/llm";
import { readPhoto, transcribe } from "./services/media";
import { readProtocol, writeRunLog } from "./services/notion";

export { labCodeMatches } from "./middleware/lab-code";

function defaultDeps(): Deps {
  return { complete, readProtocol, writeRunLog, transcribe, readPhoto, labCode: env.labCode };
}

export function createApp(deps: Deps = defaultDeps(), limits = new Limits(), now = () => Date.now()) {
  const daily = (route: Route, message: string) => {
    if (!limits.takeDaily(route, now())) throw new DailyCapReached(message);
  };
  const ctx = { deps, daily };

  const app = new Hono();
  // The packaged app runs from the Even host, whose origin varies; no cookies are used, so any
  // origin may call and the caps carry the protection.
  app.use(
    "/api/*",
    cors({ origin: "*", allowMethods: ["GET", "POST"], allowHeaders: ["content-type", "x-lab-code"] }),
  );
  app.use("/api/*", bodyLimits());
  app.use("/api/*", perClientLimit(limits, now));
  app.use("/api/*", labCode(deps.labCode));
  app.onError(onError);

  app.get("/api/health", (c) => c.json({ ok: true }));
  app.route("/api", parseRoutes(ctx));
  app.route("/api", notionRoutes(ctx));
  app.route("/api", mediaRoutes(ctx));
  return app;
}
