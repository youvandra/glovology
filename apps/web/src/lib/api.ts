// Calls to apps/api. Every failure comes back as one plain sentence from the server.

import type { GuardedStep } from "@app/core/guard";
import type { Run } from "@app/core/runner";
import { env } from "./env";

export class ApiError extends Error {}

async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${env.VITE_API_URL}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError("The Glovology server cannot be reached.");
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

export const api = {
  parse: (text: string) => post<ParseResult>("/api/parse", { text }),
  notionProtocol: (url: string) => post<{ title: string; text: string }>("/api/notion/protocol", { url }),
  runLog: (run: Run) => post<{ url: string }>("/api/notion/run-log", run),
  alert: (text: string) => post<{ ok: true }>("/api/alert", { text }),
};
