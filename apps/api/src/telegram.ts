// The lab's Telegram group: timer alerts for when the scientist has stepped away from the bench,
// with an "I've Got It" button a teammate presses to take the timer.

import { alertText, type Taker, type TimerAlert, takerName } from "@app/core/alert";
import { env } from "./env";
import type { Messenger } from "./timers";

export class TelegramUnavailable extends Error {}

/** Callback data on the button: "take:<timer id>". */
export const TAKE_PREFIX = "take:";
export const TAKE_LABEL = "🙋 I've Got It";

async function call<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const { token, chatId } = env.telegram;
  if (!token || !chatId) throw new TelegramUnavailable("Telegram is not connected yet.");
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => null)) as { ok?: boolean; result?: T } | null;
  if (!res.ok || !json?.ok) throw new TelegramUnavailable(`Telegram answered ${res.status}.`);
  return json.result as T;
}

const button = (data: string) => ({
  inline_keyboard: [[{ text: TAKE_LABEL, callback_data: `${TAKE_PREFIX}${data}` }]],
});

export const telegram: Messenger & { answer: (callbackId: string, text: string) => Promise<void> } = {
  async send(text, buttonData) {
    const sent = await call<{ message_id: number }>("sendMessage", {
      chat_id: env.telegram.chatId,
      text,
      link_preview_options: { is_disabled: true },
      ...(buttonData ? { reply_markup: button(buttonData) } : {}),
    });
    return { messageId: sent.message_id };
  },
  async edit(messageId, text) {
    // Sent without reply_markup, so the button goes away once someone has the timer.
    await call("editMessageText", {
      chat_id: env.telegram.chatId,
      message_id: messageId,
      text,
      link_preview_options: { is_disabled: true },
    });
  },
  async answer(callbackId, text) {
    await call("answerCallbackQuery", { callback_query_id: callbackId, text });
  },
};

/** One-off alert from the phone, for timers the server is not holding. */
export async function sendAlert(alert: TimerAlert): Promise<void> {
  await telegram.send(alertText(alert), null);
}

export type TakePress = { callbackId: string; timerId: string; taker: Taker };

/**
 * Reads a webhook update. Returns the button press when it is a take from the lab's own chat,
 * else null (any other update is ignored).
 */
export function readTakePress(update: unknown, chatId: string | undefined, now: number): TakePress | null {
  const q = (update as { callback_query?: Record<string, unknown> } | null)?.callback_query;
  if (!q || typeof q.id !== "string" || typeof q.data !== "string") return null;
  if (!q.data.startsWith(TAKE_PREFIX)) return null;
  const message = q.message as { chat?: { id?: number | string } } | undefined;
  if (chatId === undefined || String(message?.chat?.id) !== String(chatId)) return null;
  const from = q.from as { first_name?: string; last_name?: string } | undefined;
  return {
    callbackId: q.id,
    timerId: q.data.slice(TAKE_PREFIX.length),
    taker: { name: takerName(from?.first_name, from?.last_name), at: now },
  };
}
