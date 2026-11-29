// The only reader of process.env for the API, checked once at start. A value that is set but wrong
// (a port out of range, an address that is no URL, a lab code under 8 characters) stops the server
// with the variable's name. A value left unset turns its integration off, and the route says so in
// plain words.

import { z } from "zod";

const optional = z
  .string()
  .trim()
  .transform((v) => (v === "" ? undefined : v))
  .optional();
const url = z.url({ protocol: /^https?$/ });

const schema = z.object({
  API_PORT: z.coerce.number().int().min(1).max(65_535).default(8787),
  /** Bind address; the server keeps it on loopback behind nginx. */
  API_HOST: z.string().trim().min(1).default("127.0.0.1"),
  LLM_BASE_URL: url.default("https://ai.sumopod.com/v1"),
  LLM_API_KEY: optional,
  LLM_MODEL: z.string().trim().min(1).default("deepseek-v4.1-flash"),
  MEDIA_BASE_URL: url.optional(),
  MEDIA_API_KEY: optional,
  /** Speech to text through POST /audio/transcriptions, e.g. whisper-1. */
  STT_MODEL: optional,
  /** Image reading through chat completions with an image part. */
  VISION_MODEL: optional,
  /** Public integration for "Connect Notion"; each user's token reaches only the pages they pick. */
  NOTION_CLIENT_ID: optional,
  NOTION_CLIENT_SECRET: optional,
  /** 32 random bytes as hex; seals each user's Notion connection, which the phone keeps. */
  NOTION_SEAL_KEY: optional.refine(
    (v) => v === undefined || /^[0-9a-f]{64}$/i.test(v),
    "must be 64 hex characters",
  ),
  /** This server's public origin, for the OAuth redirect, e.g. https://glovology.web.id */
  PUBLIC_URL: url.optional(),
  /** Lab mode: one server token for the whole lab, used when a phone has no connection of its own. */
  NOTION_TOKEN: optional,
  /** Protocols are read only from this page and the pages under it. */
  NOTION_PROTOCOL_ROOT: optional,
  /** Page under which each run log is created. */
  NOTION_LOG_PARENT_ID: optional,
  /**
   * Shared code the lab's phones send in X-Lab-Code. Routes that read and write Notion or spend on
   * voice notes and photos refuse without it; with no code set they stay closed.
   */
  LAB_CODE: optional.refine((v) => v === undefined || v.length >= 8, "must be at least 8 characters"),
});

/** Blank values count as unset, the way a copied `.env.example` leaves them. */
function blanksRemoved(source: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(
    Object.entries(source).filter((e): e is [string, string] => (e[1] ?? "").trim() !== ""),
  );
}

export function loadEnv(source: NodeJS.ProcessEnv) {
  const parsed = schema.safeParse(blanksRemoved(source));
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
    throw new Error(`The API's environment is not valid:\n${lines.join("\n")}`);
  }
  const e = parsed.data;
  return {
    port: e.API_PORT,
    host: e.API_HOST,
    llm: { baseUrl: e.LLM_BASE_URL, apiKey: e.LLM_API_KEY, model: e.LLM_MODEL },
    /**
     * Voice notes and printed-protocol photos. Each stays off until its model is named, so nothing
     * is spent by default. Both use the model service's key and address unless their own are set.
     */
    media: {
      baseUrl: e.MEDIA_BASE_URL ?? e.LLM_BASE_URL,
      apiKey: e.MEDIA_API_KEY ?? e.LLM_API_KEY,
      sttModel: e.STT_MODEL,
      visionModel: e.VISION_MODEL,
    },
    notion: {
      oauth:
        e.NOTION_CLIENT_ID && e.NOTION_CLIENT_SECRET && e.NOTION_SEAL_KEY && e.PUBLIC_URL
          ? {
              clientId: e.NOTION_CLIENT_ID,
              clientSecret: e.NOTION_CLIENT_SECRET,
              sealKey: e.NOTION_SEAL_KEY,
              redirectUri: `${e.PUBLIC_URL.replace(/\/$/, "")}/api/notion/callback`,
            }
          : undefined,
      token: e.NOTION_TOKEN,
      protocolRootId: e.NOTION_PROTOCOL_ROOT,
      logParentId: e.NOTION_LOG_PARENT_ID,
    },
    labCode: e.LAB_CODE,
  } as const;
}

export const env = loadEnv(process.env);
