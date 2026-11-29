import { describe, expect, it } from "vitest";
import { loadEnv } from "./env";

describe("loadEnv", () => {
  it("turns blank and missing integrations off and fills defaults", () => {
    const env = loadEnv({ LLM_API_KEY: " ", NOTION_TOKEN: "" });
    expect(env.port).toBe(8787);
    expect(env.llm.apiKey).toBeUndefined();
    expect(env.notion.token).toBeUndefined();
    expect(env.media.baseUrl).toBe(env.llm.baseUrl);
  });

  it("names every variable that is set but wrong", () => {
    expect(() => loadEnv({ API_PORT: "99999", LLM_BASE_URL: "sumopod", LAB_CODE: "short" })).toThrow(
      /API_PORT[\s\S]*LLM_BASE_URL[\s\S]*LAB_CODE: must be at least 8 characters/,
    );
  });
});
