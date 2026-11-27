// The Telegram timer alert. The phone sends these fields and the server writes the message, so the
// public alert route can only ever post a timer alert about a run.

import { extractQuantities } from "./quantities";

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
