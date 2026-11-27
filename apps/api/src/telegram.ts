// Timer alerts to the lab's Telegram group, for when the scientist has stepped away from the bench.

import { alertText, type TimerAlert } from "@app/core/alert";
import { env } from "./env";

export class TelegramUnavailable extends Error {}

export async function sendAlert(alert: TimerAlert): Promise<void> {
  const text = alertText(alert);
  const { token, chatId } = env.telegram;
  if (!token || !chatId) throw new TelegramUnavailable("Telegram is not connected yet.");
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_notification: false,
      link_preview_options: { is_disabled: true },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new TelegramUnavailable(`Telegram answered ${res.status}.`);
}
