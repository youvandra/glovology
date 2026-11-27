import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { env } from "./env";

serve({ fetch: createApp().fetch, port: env.port, hostname: env.host }, (info) => {
  console.log(`Glovology API on http://${env.host}:${info.port}`);
});
