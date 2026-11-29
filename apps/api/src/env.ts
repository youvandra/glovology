// The only reader of process.env for the API. Each integration is optional: when its variables
// are missing the route says so in plain words instead of failing at start.

function read(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export const env = {
  port: Number(read("API_PORT") ?? 8787),
  /** Bind address; the server keeps it on loopback behind nginx. */
  host: read("API_HOST") ?? "127.0.0.1",
  llm: {
    baseUrl: read("LLM_BASE_URL") ?? "https://ai.sumopod.com/v1",
    apiKey: read("LLM_API_KEY"),
    model: read("LLM_MODEL") ?? "deepseek-v4.1-flash",
  },
  /**
   * Voice notes and printed-protocol photos. Each stays off until its model is named, so nothing is
   * spent by default. Both use the model service's key and address unless their own are set.
   */
  media: {
    baseUrl: read("MEDIA_BASE_URL") ?? read("LLM_BASE_URL") ?? "https://ai.sumopod.com/v1",
    apiKey: read("MEDIA_API_KEY") ?? read("LLM_API_KEY"),
    /** Speech to text through POST /audio/transcriptions, e.g. whisper-1. */
    sttModel: read("STT_MODEL"),
    /** Image reading through chat completions with an image part. */
    visionModel: read("VISION_MODEL"),
  },
  notion: {
    token: read("NOTION_TOKEN"),
    /** Protocols are read only from this page and the pages under it. */
    protocolRootId: read("NOTION_PROTOCOL_ROOT"),
    /** Page under which each run log is created. */
    logParentId: read("NOTION_LOG_PARENT_ID"),
  },
  /**
   * Shared code the lab's phones send in X-Lab-Code. Routes that read and write Notion or spend on
   * voice notes and photos refuse without it; with no code set they stay closed.
   */
  labCode: read("LAB_CODE"),
} as const;
