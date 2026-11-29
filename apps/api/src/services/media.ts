// Speech to text for voice notes and text from a photo of a printed protocol, both through an
// OpenAI-compatible service. Neither result is trusted as a step: a voice note is stored as a note,
// and a photo's text goes back to the scientist to check against the paper before the guard runs.

import { env } from "../env";

export class MediaUnavailable extends Error {}

/** Lab words the speech model should spell the lab's way. */
const STT_PROMPT =
  "Bench note during a lab protocol. Units: µL, mL, mM, °C, x g, rpm, min. Words: pellet, supernatant, " +
  "centrifuge, vortex, aliquot, eluate, master mix, tube.";

const PHOTO_PROMPT = [
  "This is a photo of a printed lab protocol.",
  "Write out its text exactly as printed, line by line, keeping every number, unit and step number.",
  "Do not fix, round, convert or complete anything. Write [unclear] for any word or number you cannot read.",
  "Leave out page headers, footers and handwriting. Reply with the protocol text only.",
].join(" ");

const url = (path: string) => `${env.media.baseUrl.replace(/\/$/, "")}${path}`;

function keyFor(model: string | undefined, off: string): { key: string; model: string } {
  if (!model) throw new MediaUnavailable(off);
  if (!env.media.apiKey) throw new MediaUnavailable("No model key is set on the server.");
  return { key: env.media.apiKey, model };
}

export async function transcribe(wav: Uint8Array<ArrayBuffer>): Promise<string> {
  const { key, model } = keyFor(
    env.media.sttModel,
    "Voice notes are off on this server. The hold still flags the step.",
  );
  const form = new FormData();
  form.append("file", new Blob([wav], { type: "audio/wav" }), "note.wav");
  form.append("model", model);
  form.append("prompt", STT_PROMPT);
  form.append("response_format", "json");
  const res = await fetch(url("/audio/transcriptions"), {
    method: "POST",
    headers: { authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new MediaUnavailable(`The speech service answered ${res.status}.`);
  const data = (await res.json()) as { text?: string };
  return (data.text ?? "").trim();
}

type ChatReply = { choices?: { message?: { content?: string }; finish_reason?: string }[] };

/** `image` is a data URL (data:image/jpeg;base64,...). */
export async function readPhoto(image: string): Promise<string> {
  const { key, model } = keyFor(
    env.media.visionModel,
    "Photo import is off on this server. Paste the text instead.",
  );
  const res = await fetch(url("/chat/completions"), {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 4_096,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: PHOTO_PROMPT },
            { type: "image_url", image_url: { url: image } },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new MediaUnavailable(`The image service answered ${res.status}.`);
  const choice = ((await res.json()) as ChatReply).choices?.[0];
  if (choice?.finish_reason === "length")
    throw new MediaUnavailable("The page has too much text for one photo.");
  const text = choice?.message?.content?.trim();
  if (!text) throw new MediaUnavailable("No text was read from the photo.");
  return text;
}
