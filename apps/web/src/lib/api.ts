// Calls to apps/api. Every failure comes back as one plain sentence from the server.

import type { TimerAlert } from "@app/core/alert";
import { canStart, type GuardedStep, guardProtocol } from "@app/core/guard";
import { splitProtocol } from "@app/core/parse";
import type { Run } from "@app/core/runner";
import { env } from "./env";

export class ApiError extends Error {}
/** The server could not be reached at all (no answer, as opposed to an error answer). */
export class OfflineError extends ApiError {}

// A production build with no API origin (the packaged app on its own) has no server to call.
const noServer = import.meta.env.PROD && env.VITE_API_URL === "";

async function post<T>(path: string, body: unknown): Promise<T> {
  if (noServer) throw new OfflineError("This build has no Glovology server, so Notion and Telegram are off.");
  let res: Response;
  try {
    res = await fetch(`${env.VITE_API_URL}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new OfflineError("The Glovology server cannot be reached.");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(data.error ?? `The server answered ${res.status}.`);
  return data;
}

export type ParseResult = {
  mode: "model" | "offline";
  note?: string;
  steps: GuardedStep[];
  canStart: boolean;
};

/** Same result the server gives without a model: line split, then the same number guard. */
export function parseOnDevice(text: string, note: string): ParseResult {
  const steps = guardProtocol(splitProtocol(text), text);
  return { mode: "offline", note, steps, canStart: canStart(steps) };
}

export const api = {
  // With no server in reach (the packaged app away from its API), the guard still runs here.
  parse: (text: string) =>
    post<ParseResult>("/api/parse", { text }).catch((e: unknown) => {
      if (e instanceof OfflineError)
        return parseOnDevice(text, "the server is out of reach, checked on this phone");
      throw e;
    }),
  notionProtocol: (url: string) => post<{ title: string; text: string }>("/api/notion/protocol", { url }),
  runLog: (run: Run) => post<{ url: string }>("/api/notion/run-log", run),
  alert: (alert: TimerAlert) => post<{ ok: true }>("/api/alert", alert),
};
