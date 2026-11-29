// One place decides how a failure reads to the phone. Known failures (a service that is off, a cap
// reached, an unreadable model reply) answer 503 with their own plain sentence; anything else is
// logged and answers a generic 500.

import { ParseError } from "@app/core/parse";
import type { ErrorHandler } from "hono";
import { LlmUnavailable } from "../services/llm";
import { MediaUnavailable } from "../services/media";
import { NotionUnavailable } from "../services/notion";

/** A route's daily cap is used up. */
export class DailyCapReached extends Error {}

/** A failure whose message is written for the scientist and safe to show. */
export function isKnown(err: unknown): err is Error {
  return (
    err instanceof LlmUnavailable ||
    err instanceof NotionUnavailable ||
    err instanceof MediaUnavailable ||
    err instanceof ParseError ||
    err instanceof DailyCapReached
  );
}

export const onError: ErrorHandler = (err, c) => {
  if (isKnown(err)) return c.json({ error: err.message }, 503);
  console.error(err);
  return c.json({ error: "Something went wrong on the server." }, 500);
};
