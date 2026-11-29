// Calls to apps/api. Every failure comes back as one plain sentence from the server.

import { canStart, type GuardedStep, guardProtocol } from "@app/core/guard";
import { splitProtocol } from "@app/core/parse";
import type { Run } from "@app/core/runner";
import { env } from "./env";
import { readLabCode } from "./lab-code";
import { type NotionConnection, notionConnection } from "./notion-connection";

export class ApiError extends Error {}
/** The server could not be reached at all (no answer, as opposed to an error answer). */
export class OfflineError extends ApiError {}

// A production build with no API origin (the packaged app on its own) has no server to call.
const noServer = import.meta.env.PROD && env.VITE_API_URL === "";

async function post<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (noServer)
    throw new OfflineError("This build has no Glovology server, so Notion, voice notes and photos are off.");
  let res: Response;
  try {
    const code = readLabCode();
    const headers = new Headers(init?.headers);
    if (code) headers.set("x-lab-code", code);
    // The user's own Notion goes only to the Notion routes.
    const own = path.startsWith("/api/notion/") ? notionConnection.read() : null;
    if (own) headers.set("x-notion-connection", own.connection);
    res = await fetch(`${env.VITE_API_URL}${path}`, { ...init, headers });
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
  /** Where the browser signs in to Notion for this pairing. */
  notionConnectUrl: (pair: string) => `${env.VITE_API_URL}/api/notion/connect?pair=${pair}`,
  /** The sealed connection once the sign-in finished; null while it is still under way. */
  notionPair: (pair: string) =>
    request<NotionConnection>(`/api/notion/pair/${pair}`).catch((e: unknown) => {
      if (e instanceof OfflineError) throw e;
      return null;
    }),
  /** Words of a voice note held on the glasses. */
  voice: (wav: Uint8Array<ArrayBuffer>) =>
    request<{ text: string }>("/api/voice", {
      method: "POST",
      headers: { "content-type": "audio/wav" },
      body: wav,
    }).then((r) => r.text),
  /** Text of a printed protocol from a photo (data URL), for the scientist to check. */
  photo: (image: string) => post<{ text: string }>("/api/photo", { image }).then((r) => r.text),
};
