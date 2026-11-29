import { guardProtocol } from "@app/core/guard";
import { endRun, next, startRun } from "@app/core/runner";
import { describe, expect, it, vi } from "vitest";
import { createApp, labCodeMatches } from "./app";
import { Limits } from "./middleware/rate-limit";
import { LlmUnavailable } from "./services/llm";
import { MediaUnavailable } from "./services/media";
import { blocksToText, NOTION_BATCH, notionId, runLogPlan } from "./services/notion-format";

const PROTOCOL = "1. Add 200 µL buffer.\n2. Incubate at 37 °C for 5 min.";

/** Lab code set, media models answering; each test overrides what it checks. */
function base() {
  return {
    labCode: LAB,
    notionConnect: null,
    now: () => Date.now(),
    transcribe: vi.fn(async () => "pellet looked loose, spun 2 min more"),
    readPhoto: vi.fn(async () => "1. Add 200 µL buffer."),
  };
}

function appWith(reply: string | Error) {
  return createApp({
    ...base(),
    complete: vi.fn(async () => {
      if (reply instanceof Error) throw reply;
      return reply;
    }),
    readProtocol: vi.fn(),
    writeRunLog: vi.fn(async () => ({ url: "https://notion.so/x" })),
  });
}

const LAB = "bench-code-42";

/** A finished one-step run, as the phone sends it to the run log. */
const RUN = endRun(
  startRun(
    "r1",
    "Miniprep",
    guardProtocol([{ text: "Add 200 µL buffer", source: "Add 200 µL buffer." }], PROTOCOL),
    1_000,
  ),
  61_000,
).run;

const post = (app: ReturnType<typeof createApp>, path: string, body: unknown, code: string | null = LAB) =>
  app.request(path, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json", ...(code ? { "x-lab-code": code } : {}) },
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
    const table = runLogPlan(run).page[1] as unknown as {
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
  const small = () => new Limits({ parse: 1, notion_read: 1, run_log: 1, voice: 1, photo: 1 }, 3);

  it("falls back to the line splitter once the model's daily cap is used", async () => {
    const reply = JSON.stringify({ steps: [{ text: "Add 200 µL buffer", source: "Add 200 µL buffer." }] });
    const complete = vi.fn(async () => reply);
    const app = createApp({ ...base(), complete, readProtocol: vi.fn(), writeRunLog: vi.fn() }, small());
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

  it("answers 503 when the run log cap is used and 429 past the per-minute limit", async () => {
    const app = createApp(
      {
        ...base(),
        complete: vi.fn(),
        readProtocol: vi.fn(),
        writeRunLog: vi.fn(async () => ({ url: "https://notion.so/x" })),
      },
      small(),
    );
    expect((await post(app, "/api/notion/run-log", RUN)).status).toBe(200);
    expect((await post(app, "/api/notion/run-log", RUN)).status).toBe(503);
    expect((await post(app, "/api/notion/run-log", RUN)).status).toBe(503);
    expect((await post(app, "/api/notion/run-log", RUN)).status).toBe(429);
  });

  it("allows any origin and resets caps on a new UTC day", async () => {
    const res = await appWith("{}").request("/api/health", { headers: { origin: "https://example.org" } });
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    const limits = small();
    expect(limits.takeDaily("photo", Date.UTC(2026, 10, 27, 23))).toBe(true);
    expect(limits.takeDaily("photo", Date.UTC(2026, 10, 27, 23, 30))).toBe(false);
    expect(limits.takeDaily("photo", Date.UTC(2026, 10, 28, 0, 1))).toBe(true);
  });
});

describe("POST /api/notion/run-log", () => {
  const steps = guardProtocol([{ text: "Add 200 µL buffer", source: "Add 200 µL buffer." }], PROTOCOL);

  it("passes a valid run and refuses a malformed or oversized one", async () => {
    const writeRunLog = vi.fn(async () => ({ url: "https://notion.so/x" }));
    const app = createApp({
      ...base(),
      complete: vi.fn(),
      readProtocol: vi.fn(),
      writeRunLog,
    });
    const run = endRun(startRun("r1", "Miniprep", steps, 1_000), 61_000).run;
    expect((await post(app, "/api/notion/run-log", run)).status).toBe(200);
    expect((await post(app, "/api/notion/run-log", { ...run, steps: [] })).status).toBe(400);
    expect((await post(app, "/api/notion/run-log", { ...run, protocolTitle: "x".repeat(500) })).status).toBe(
      400,
    );
    const stray = { ...run, notes: [{ id: "n", stepIndex: 9, text: "x", at: 1, undoUntil: 2 }] };
    expect((await post(app, "/api/notion/run-log", stray)).status).toBe(400);
    expect(writeRunLog).toHaveBeenCalledTimes(1);
  });

  it("keeps samples and marks, and refuses a mark on a step the run does not have", async () => {
    const writeRunLog = vi.fn(async (_run: unknown) => ({ url: "https://notion.so/x" }));
    const app = createApp({
      ...base(),
      complete: vi.fn(),
      readProtocol: vi.fn(),
      writeRunLog,
    });
    const each = steps.map((s) => ({ ...s, scale: "each" as const }));
    let run = startRun("r1", "Miniprep", each, 1_000, 2);
    run = next(run, 2_000).run;
    run = endRun(run, 61_000).run;
    expect((await post(app, "/api/notion/run-log", run)).status).toBe(200);
    expect(writeRunLog.mock.calls[0]?.[0]).toMatchObject({ samples: 2, marks: [{ item: 1 }] });
    const over = { ...run, marks: [{ stepIndex: 4, item: 1, at: 2_000 }] };
    expect((await post(app, "/api/notion/run-log", over)).status).toBe(400);
  });

  it("splits a long log into batches Notion accepts", () => {
    let run = startRun("r1", "Long", steps, 0);
    run = {
      ...run,
      visits: Array.from({ length: 250 }, (_, i) => ({ stepIndex: 0, enteredAt: i, leftAt: i + 1 })),
    };
    const plan = runLogPlan(run);
    const table = plan.page[1] as unknown as { table: { children: unknown[] } };
    expect(table.table.children).toHaveLength(NOTION_BATCH);
    expect(plan.moreRows.map((b) => b.length)).toEqual([100, 51]);
    expect(plan.tail.flat()).toHaveLength(2);
    expect([...plan.moreRows, ...plan.tail].every((b) => b.length <= NOTION_BATCH)).toBe(true);
  });
});

describe("lab code", () => {
  const app = () =>
    createApp({
      ...base(),
      complete: vi.fn(async () => "{}"),
      readProtocol: vi.fn(),
      writeRunLog: vi.fn(async () => ({ url: "https://notion.so/x" })),
    });

  it("refuses Notion, voice and photo routes without the right code", async () => {
    for (const path of ["/api/notion/protocol", "/api/notion/run-log", "/api/voice", "/api/photo"]) {
      expect((await post(app(), path, RUN, null)).status).toBe(403);
      expect((await post(app(), path, RUN, "wrong-code-99")).status).toBe(403);
    }
    expect((await post(app(), "/api/notion/run-log", RUN)).status).toBe(200);
  });

  it("keeps parsing open for the sample run", async () => {
    expect((await post(app(), "/api/parse", { text: PROTOCOL }, null)).status).toBe(200);
  });

  it("stays closed when the server has no code or a short one", () => {
    expect(labCodeMatches(undefined, "anything")).toBe(false);
    expect(labCodeMatches("short", "short")).toBe(false);
    expect(labCodeMatches(LAB, ` ${LAB} `)).toBe(true);
  });
});

/** A WAV file of `seconds` of silence at 16 kHz, 16-bit mono. */
function wav(seconds: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(44 + Math.round(seconds * 32_000));
  bytes.set(new TextEncoder().encode("RIFF"), 0);
  return bytes;
}

const sendWav = (
  app: ReturnType<typeof createApp>,
  body: Uint8Array<ArrayBuffer>,
  code: string | null = LAB,
) =>
  app.request("/api/voice", {
    method: "POST",
    body,
    headers: { "content-type": "audio/wav", ...(code ? { "x-lab-code": code } : {}) },
  });

describe("POST /api/voice", () => {
  it("returns the words of a held note", async () => {
    const res = await sendWav(appWith("{}"), wav(3));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: "pellet looked loose, spun 2 min more" });
  });

  it("needs the lab code, since it spends", async () => {
    expect((await sendWav(appWith("{}"), wav(3), null)).status).toBe(403);
  });

  it("refuses a recording that is not WAV, too short or too long", async () => {
    const app = appWith("{}");
    expect((await sendWav(app, new Uint8Array(40_000))).status).toBe(400);
    expect((await sendWav(app, wav(0.1))).status).toBe(400);
    expect((await sendWav(app, wav(16))).status).toBe(413);
  });

  it("says plainly when voice notes are off", async () => {
    const app = createApp({
      ...base(),
      complete: vi.fn(),
      readProtocol: vi.fn(),
      writeRunLog: vi.fn(async () => ({ url: "https://notion.so/x" })),
      transcribe: vi.fn(async () => {
        throw new MediaUnavailable("Voice notes are off on this server. The hold still flags the step.");
      }),
    });
    const res = await sendWav(app, wav(2));
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: string }).error).toContain("off on this server");
  });
});

describe("POST /api/photo", () => {
  const JPEG = `data:image/jpeg;base64,${"A".repeat(400)}`;

  it("returns the printed text for the scientist to check", async () => {
    const res = await post(appWith("{}"), "/api/photo", { image: JPEG });
    expect(await res.json()).toEqual({ text: "1. Add 200 µL buffer." });
  });

  it("refuses anything that is not an image data URL", async () => {
    const res = await post(appWith("{}"), "/api/photo", { image: "https://example.com/p.jpg" });
    expect(res.status).toBe(400);
  });

  it("needs the lab code", async () => {
    expect((await post(appWith("{}"), "/api/photo", { image: JPEG }, null)).status).toBe(403);
  });
});

describe("review fixes 29 Nov", () => {
  it("counts a user's own Notion calls against that connection, not the lab's day", () => {
    const limits = new Limits({ parse: 1, notion_read: 1, run_log: 1, voice: 1, photo: 1 }, 30, {
      run_log: 2,
    });
    const t = Date.UTC(2026, 10, 29, 12);
    expect(limits.takeDailyFor("run_log", "user-a", t)).toBe(true);
    expect(limits.takeDailyFor("run_log", "user-a", t)).toBe(true);
    expect(limits.takeDailyFor("run_log", "user-a", t)).toBe(false);
    // Another user and the lab still have their own room.
    expect(limits.takeDailyFor("run_log", "user-b", t)).toBe(true);
    expect(limits.takeDaily("run_log", t)).toBe(true);
    // A new UTC day resets the per-connection count.
    expect(limits.takeDailyFor("run_log", "user-a", Date.UTC(2026, 10, 30, 0, 1))).toBe(true);
  });

  it("answers 400, not 500, to a body that is not JSON", async () => {
    const res = await appWith("{}").request("/api/parse", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "not json",
    });
    expect(res.status).toBe(400);
  });
});
