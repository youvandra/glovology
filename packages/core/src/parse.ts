// Turning protocol text into draft steps. The model only proposes; guard.ts decides.
// This file holds the prompt, the reply parser and an offline splitter that needs no model.

import type { DraftStep } from "./guard";

export const PARSE_SYSTEM_PROMPT = `You split a wet-lab protocol into short steps for a heads-up display.
Rules:
- One physical action per step, in protocol order.
- "text": at most 60 characters, imperative, keep every volume, duration, temperature, speed and count exactly as written in the protocol, with the same unit.
- "source": copy the protocol sentence(s) the step comes from, character for character. Never paraphrase the source.
- Never compute, convert, round or add a number. If the protocol gives none, write none.
- Skip headings, safety boilerplate and references.
Reply with JSON only: {"steps":[{"text":"...","source":"..."}]}`;

export function parseUserPrompt(protocol: string): string {
  return `Protocol:\n"""\n${protocol}\n"""`;
}

export class ParseError extends Error {}

/** Reads the model reply. Accepts a bare JSON object or one wrapped in a code fence. */
export function readDraftSteps(reply: string): DraftStep[] {
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start === -1 || end <= start) throw new ParseError("The model reply has no JSON object.");
  let data: unknown;
  try {
    data = JSON.parse(reply.slice(start, end + 1));
  } catch {
    throw new ParseError("The model reply is not valid JSON.");
  }
  const steps = (data as { steps?: unknown }).steps;
  if (!Array.isArray(steps)) throw new ParseError("The model reply has no steps list.");
  const drafts = steps.flatMap((s): DraftStep[] => {
    const text = (s as { text?: unknown }).text;
    const source = (s as { source?: unknown }).source;
    return typeof text === "string" && typeof source === "string" && text.trim() !== ""
      ? [{ text: text.trim(), source: source.trim() }]
      : [];
  });
  if (drafts.length === 0) throw new ParseError("The model reply has no usable steps.");
  return drafts;
}

const NUMBERED = /^\s*(?:step\s*)?\d{1,3}\s*[.)]\s+/i;
const BULLET = /^\s*[-*•]\s+/;

/**
 * Offline splitter: one step per numbered or bulleted line, text equal to source. Used when no
 * model is configured and as the eval baseline. It never invents a number because it never
 * rewrites anything.
 */
export function splitProtocol(protocol: string): DraftStep[] {
  const lines = protocol.split(/\r?\n/);
  const items: string[] = [];
  for (const line of lines) {
    if (NUMBERED.test(line) || BULLET.test(line)) {
      items.push(line.replace(NUMBERED, "").replace(BULLET, "").trim());
    } else if (line.trim() !== "" && items.length > 0) {
      items[items.length - 1] = `${items.at(-1)} ${line.trim()}`;
    }
  }
  const chunks = items.length > 0 ? items : protocol.split(/(?<=\.)\s+(?=[A-Z])/).map((s) => s.trim());
  return chunks.filter((c) => c !== "").map((c) => ({ text: c, source: c }));
}
