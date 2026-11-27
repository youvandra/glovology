// One call to an OpenAI-compatible chat endpoint (SumoPod, OpenRouter). The reply is draft text;
// the number guard decides what reaches the lens.

import { env } from "./env";

export class LlmUnavailable extends Error {}

type ChatReply = { choices?: { message?: { content?: string } }[] };

export async function complete(system: string, user: string): Promise<string> {
  const { baseUrl, apiKey, model } = env.llm;
  if (!apiKey) throw new LlmUnavailable("No model key is set, so the offline splitter is used.");
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      temperature: 0,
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
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new LlmUnavailable("The model service sent an empty reply.");
  return content;
}
