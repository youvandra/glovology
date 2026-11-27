import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { env } from "./env";

serve({ fetch: createApp().fetch, port: env.port }, (info) => {
  console.log(`Glovology API on http://localhost:${info.port}`);
});
