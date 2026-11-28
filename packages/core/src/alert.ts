// The Telegram timer alert. The phone sends these fields and the server writes the message, so the
// public alert route can only ever post a timer alert about a run.

import { durationSeconds, extractQuantities } from "./quantities";

export type TimerAlert = {
  kind: "warning" | "done";
  runTitle: string;
  /** 1-based, as the scientist reads it. */
  stepNumber: number;
  stepText: string;
  /** The duration as the protocol wrote it, e.g. "10 min". */
  timerLabel: string;
};

/** A timer label is one duration and nothing else, as the guard takes it from the protocol. */
export function isTimerLabel(label: string): boolean {
  const trimmed = label.trim();
  const found = extractQuantities(trimmed);
  return found.length === 1 && found[0]?.kind === "duration" && found[0].raw === trimmed;
}

/** Seconds in a timer label, or null when it is not a single duration. */
export function labelSeconds(label: string): number | null {
  if (!isTimerLabel(label)) return null;
  const q = extractQuantities(label.trim())[0];
  return q ? durationSeconds(q) : null;
}

const LINK =
  /(https?:\/\/|www\.|t\.me\/|\b[a-z0-9-]+\.(com|org|net|io|me|xyz|ru|cn|ly)\b|(^|\s)@[a-z_][a-z0-9_]{4,})/i;

/** True when the text carries something Telegram would turn into a link or a mention. */
export function hasLink(text: string): boolean {
  return LINK.test(text);
}

export function alertText(alert: TimerAlert): string {
  const where = `${alert.runTitle}, step ${alert.stepNumber}: ${alert.stepText}`;
  return alert.kind === "warning"
    ? `⏱ ${alert.timerLabel} timer ends in 1 min. ${where}`
    : `✅ ${alert.timerLabel} timer is done. ${where}`;
}

/** Who answered "I've Got It" on a timer message, as the lens and the run log show it. */
export type Taker = { name: string; at: number };

const TAKER_MAX = 24;

/**
 * A Telegram first name (and last initial) cleaned for the lens: control characters and links
 * removed, clipped to fit the footer. Falls back to "A teammate".
 */
export function takerName(first: string | undefined, last?: string): string {
  const clean = (s: string | undefined) =>
    (s ?? "")
      .normalize("NFKC")
      .replace(/[\p{C}]/gu, "")
      .replace(/\s+/g, " ")
      .trim();
  const initial = clean(last).slice(0, 1);
  const name = [clean(first), initial ? `${initial}.` : ""].filter(Boolean).join(" ");
  if (name === "" || hasLink(name)) return "A teammate";
  return name.length > TAKER_MAX ? `${name.slice(0, TAKER_MAX - 1)}…` : name;
}

/** The timer message after someone takes it: same text, with who has it. */
export function takenText(alert: TimerAlert, name: string): string {
  return `${alertText(alert)}\n🙋 ${name} has it.`;
}
