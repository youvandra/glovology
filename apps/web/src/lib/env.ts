import * as z from "zod/mini";

// The only reader of import.meta.env. A missing or malformed variable fails at start.
const schema = z.object({
  VITE_SITE_URL: z._default(z.url(), "http://localhost:5173"),
  /** API origin. Empty means same origin (the Vite dev proxy); the packaged app sets it. */
  VITE_API_URL: z._default(z.string(), ""),
});

export const env = schema.parse(import.meta.env);
