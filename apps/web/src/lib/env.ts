import * as z from "zod/mini";

// The only reader of import.meta.env. A missing or malformed variable fails at start.
// zod/mini keeps the landing bundle small; feature code may use full zod for forms and APIs.
const schema = z.object({
  VITE_SITE_URL: z._default(z.url(), "http://localhost:5173"),
  VITE_CHAIN_ID: z._default(z.coerce.number(), 11155111),
});

export const env = schema.parse(import.meta.env);
