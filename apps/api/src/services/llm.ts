// One call to an OpenAI-compatible chat endpoint (SumoPod, OpenRouter). The reply is draft text;
// the number guard decides what reaches the lens.

import { env } from "../env";

export class LlmUnavailable extends Error {}

type ChatReply = { choices?: { message?: { content?: string }; finish_reason?: string }[] };

/** Room for about 200 steps of JSON; a longer reply is cut and falls back to the line splitter. */
const MAX_REPLY_TOKENS = 8_192;

export async function complete(system: string, user: string): Promise<string> {
  const { baseUrl, apiKey, model } = env.llm;
  if (!apiKey) throw new LlmUnavailable("No model key is set, so the offline splitter is used.");
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: MAX_REPLY_TOKENS,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new LlmUnavailable(`The model service answered ${res.status}.`);
  const data = (await res.json()) as ChatReply;
  const choice = data.choices?.[0];
  // A reply cut at the token limit is broken JSON; say so instead of a parse error.
  if (choice?.finish_reason === "length")
    throw new LlmUnavailable("The protocol is too long for one model reply, so it was split line by line.");
  const content = choice?.message?.content;
  if (!content) throw new LlmUnavailable("The model service sent an empty reply.");
  return content;
}
