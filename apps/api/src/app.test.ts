import { guardProtocol } from "@app/core/guard";
import { endRun, next, startRun } from "@app/core/runner";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app";
import { Limits } from "./limits";
import { LlmUnavailable } from "./llm";
import { blocksToText, notionId, runLogBlocks } from "./notion-format";

const PROTOCOL = "1. Add 200 µL buffer.\n2. Incubate at 37 °C for 5 min.";

function appWith(reply: string | Error) {
  return createApp({
    complete: vi.fn(async () => {
      if (reply instanceof Error) throw reply;
      return reply;
    }),
    readProtocol: vi.fn(),
    writeRunLog: vi.fn(),
    sendAlert: vi.fn(async () => {}),
  });
}

const post = (app: ReturnType<typeof createApp>, path: string, body: unknown) =>
  app.request(path, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });

describe("POST /api/parse", () => {
  it("guards model steps and blocks an invented number", async () => {
    const reply = JSON.stringify({
      steps: [
        { text: "Add 200 µL buffer", source: "Add 200 µL buffer." },
        { text: "Incubate 37 °C, 7 min", source: "Incubate at 37 °C for 5 min." },
      ],
    });
    const res = await post(appWith(reply), "/api/parse", { text: PROTOCOL });
    const body = (await res.json()) as { mode: string; canStart: boolean; steps: { status: string }[] };
    expect(body.mode).toBe("model");
    expect(body.steps.map((s) => s.status)).toEqual(["ok", "blocked"]);
    expect(body.canStart).toBe(false);
  });

  it("falls back to the offline splitter when no model is set", async () => {
    const res = await post(appWith(new LlmUnavailable("No model key")), "/api/parse", { text: PROTOCOL });
    const body = (await res.json()) as { mode: string; canStart: boolean; note: string };
    expect(body).toMatchObject({ mode: "offline", canStart: true, note: "No model key" });
  });

  it("refuses an empty protocol", async () => {
    const res = await post(appWith("{}"), "/api/parse", { text: " " });
    expect(res.status).toBe(400);
  });
});

describe("notion format", () => {
  it("flattens numbered and bulleted blocks", () => {
    const rt = (s: string) => ({ rich_text: [{ plain_text: s }] });
    const text = blocksToText([
      { type: "heading_2", heading_2: rt("Steps") },
      { type: "numbered_list_item", numbered_list_item: rt("Add 200 µL buffer.") },
      { type: "numbered_list_item", numbered_list_item: rt("Incubate 5 min.") },
      { type: "bulleted_list_item", bulleted_list_item: rt("Keep on ice") },
    ]);
    expect(text).toBe("Steps\n1. Add 200 µL buffer.\n2. Incubate 5 min.\n- Keep on ice");
  });

  it("writes one table row per step visit with its notes", () => {
    const steps = guardProtocol(
      [
        { text: "Add 200 µL buffer", source: "Add 200 µL buffer." },
        { text: "Incubate 37 °C, 5 min", source: "Incubate at 37 °C for 5 min." },
      ],
      PROTOCOL,
    );
    const t0 = Date.UTC(2026, 10, 27, 9, 0, 0);
    let run = startRun("r1", "Miniprep", steps, t0);
    run = next(run, t0 + 60_000).run;
    run = {
      ...run,
      notes: [{ id: "n1", stepIndex: 1, text: "ran 7 min", at: t0 + 90_000, undoUntil: t0 + 95_000 }],
    };
    run = endRun(run, t0 + 420_000).run;
    const table = runLogBlocks(run)[1] as unknown as {
      table: { children: { table_row: { cells: { text: { content: string } }[][] } }[] };
    };
    const rows = table.table.children.map((r) => r.table_row.cells.map((c) => c[0]?.text.content));
    expect(rows[2]).toEqual(["2", "Incubate 37 °C, 5 min", "09:01:00", "09:07:00", "6:00", "ran 7 min"]);
  });

  it("reads an id from a Notion link", () => {
    expect(notionId("https://www.notion.so/Lab-Miniprep-425c84df28ad8194952fc3355a6dd736?pvs=4")).toBe(
      "425c84df28ad8194952fc3355a6dd736",
    );
    expect(notionId("hello")).toBeNull();
  });
});

describe("limits", () => {
  const small = () => new Limits({ parse: 1, notion_read: 1, run_log: 1, alert: 1 }, 3);

  it("falls back to the line splitter once the model's daily cap is used", async () => {
    const reply = JSON.stringify({ steps: [{ text: "Add 200 µL buffer", source: "Add 200 µL buffer." }] });
    const complete = vi.fn(async () => reply);
    const app = createApp(
      { complete, readProtocol: vi.fn(), writeRunLog: vi.fn(), sendAlert: vi.fn(async () => {}) },
      small(),
    );
    const first = (await (await post(app, "/api/parse", { text: PROTOCOL })).json()) as { mode: string };
    const second = (await (await post(app, "/api/parse", { text: PROTOCOL })).json()) as {
      mode: string;
      note: string;
    };
    expect(first.mode).toBe("model");
    expect(second.mode).toBe("offline");
    expect(second.note).toContain("daily limit");
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it("answers 503 when the alert cap is used and 429 past the per-minute limit", async () => {
    const app = createApp(
      { complete: vi.fn(), readProtocol: vi.fn(), writeRunLog: vi.fn(), sendAlert: vi.fn(async () => {}) },
      small(),
    );
    expect((await post(app, "/api/alert", { text: "hi" })).status).toBe(200);
    expect((await post(app, "/api/alert", { text: "hi" })).status).toBe(503);
    expect((await post(app, "/api/alert", { text: "hi" })).status).toBe(503);
    expect((await post(app, "/api/alert", { text: "hi" })).status).toBe(429);
  });

  it("allows any origin and resets caps on a new UTC day", async () => {
    const res = await appWith("{}").request("/api/health", { headers: { origin: "https://example.org" } });
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    const limits = small();
    expect(limits.takeDaily("alert", Date.UTC(2026, 10, 27, 23))).toBe(true);
    expect(limits.takeDaily("alert", Date.UTC(2026, 10, 27, 23, 30))).toBe(false);
    expect(limits.takeDaily("alert", Date.UTC(2026, 10, 28, 0, 1))).toBe(true);
  });
});
