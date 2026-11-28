// Points the bot's webhook at the server and sends only button presses there.
// Usage: node --env-file=.env scripts/telegram-webhook.mjs https://your.domain
const site = process.argv[2];
const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
if (!site || !token || !secret) {
  console.error("Needs the site URL argument, TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET.");
  process.exit(1);
}
const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    url: `${site.replace(/\/$/, "")}/api/telegram/webhook`,
    secret_token: secret,
    allowed_updates: ["callback_query"],
    drop_pending_updates: true,
  }),
});
const body = await res.json();
console.log(body.ok ? "Webhook set." : `Telegram refused: ${body.description}`);
process.exit(body.ok ? 0 : 1);
