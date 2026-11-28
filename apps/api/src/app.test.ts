import { guardProtocol } from "@app/core/guard";
import { endRun, next, startRun } from "@app/core/runner";
import { describe, expect, it, vi } from "vitest";
import { createApp, labCodeMatches } from "./app";
import { Limits } from "./limits";
import { LlmUnavailable } from "./llm";
import { MediaUnavailable } from "./media";
import { blocksToText, NOTION_BATCH, notionId, runLogPlan } from "./notion-format";
import { TimerBoard } from "./timers";

const PROTOCOL = "1. Add 200 µL buffer.\n2. Incubate at 37 °C for 5 min.";

/** Telegram connected, no timers held; each test overrides what it checks. */
function base() {
  return {
    board: new TimerBoard(
      { send: vi.fn(async () => ({ messageId: 1 })), edit: vi.fn(async () => {}) },
      undefined,
    ),
    answerPress: vi.fn(async () => {}),
    telegram: { chatId: "-100", webhookSecret: "s3cret", ready: true },
    labCode: LAB,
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
    writeRunLog: vi.fn(),
    sendAlert: vi.fn(async () => {}),
  });
}

const LAB = "bench-code-42";

const post = (app: ReturnType<typeof createApp>, path: string, body: unknown, code: string | null = LAB) =>
  app.request(path, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json", ...(code ? { "x-lab-code": code } : {}) },
  });

const ALERT = {
  kind: "done",
  runTitle: "Miniprep",
  stepNumber: 2,
  stepText: "Incubate 37 °C, 5 min",
  timerLabel: "5 min",
};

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
  const small = () => new Limits({ parse: 1, notion_read: 1, run_log: 1, alert: 1, voice: 1, photo: 1 }, 3);

  it("falls back to the line splitter once the model's daily cap is used", async () => {
    const reply = JSON.stringify({ steps: [{ text: "Add 200 µL buffer", source: "Add 200 µL buffer." }] });
    const complete = vi.fn(async () => reply);
    const app = createApp(
      { ...base(), complete, readProtocol: vi.fn(), writeRunLog: vi.fn(), sendAlert: vi.fn(async () => {}) },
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
      {
        ...base(),
        complete: vi.fn(),
        readProtocol: vi.fn(),
        writeRunLog: vi.fn(),
        sendAlert: vi.fn(async () => {}),
      },
      small(),
    );
    expect((await post(app, "/api/alert", ALERT)).status).toBe(200);
    expect((await post(app, "/api/alert", ALERT)).status).toBe(503);
    expect((await post(app, "/api/alert", ALERT)).status).toBe(503);
    expect((await post(app, "/api/alert", ALERT)).status).toBe(429);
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

describe("POST /api/alert", () => {
  const sent = () => {
    const sendAlert = vi.fn(async () => {});
    const app = createApp({
      ...base(),
      complete: vi.fn(),
      readProtocol: vi.fn(),
      writeRunLog: vi.fn(),
      sendAlert,
    });
    return { app, sendAlert };
  };

  it("sends the structured alert and nothing else", async () => {
    const { app, sendAlert } = sent();
    const res = await post(app, "/api/alert", { ...ALERT, extra: "ignored" });
    expect(res.status).toBe(200);
    expect(sendAlert).toHaveBeenCalledWith(ALERT);
  });

  it("refuses free text, links and a label that is not a duration", async () => {
    const { app, sendAlert } = sent();
    const cases = [
      { text: "free text" },
      { ...ALERT, stepText: "Visit https://example.org now" },
      { ...ALERT, runTitle: "Join t.me/somegroup" },
      { ...ALERT, stepText: "ping @someone_here" },
      { ...ALERT, timerLabel: "buy now" },
      { ...ALERT, timerLabel: "5 min and 200 µL" },
      { ...ALERT, stepNumber: 0 },
    ];
    for (const body of cases) expect((await post(app, "/api/alert", body)).status).toBe(400);
    expect(sendAlert).not.toHaveBeenCalled();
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
      sendAlert: vi.fn(),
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
      sendAlert: vi.fn(),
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

describe("server-held timers and the Telegram button", () => {
  const HELD = {
    runId: "run-12345678",
    timerKey: "1:0",
    runTitle: "Miniprep",
    stepNumber: 2,
    stepText: "Spin 10 min",
    timerLabel: "10 min",
  };
  const press = (data: string, chatId: number | string = -100) => ({
    callback_query: {
      id: "cb1",
      data,
      from: { first_name: "Rina", last_name: "Putri" },
      message: { chat: { id: chatId } },
    },
  });
  const webhook = (app: ReturnType<typeof createApp>, body: unknown, secret = "s3cret") =>
    app.request("/api/telegram/webhook", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": secret },
    });

  function setup() {
    const fired: (() => void)[] = [];
    let clock = 1_000_000;
    const send = vi.fn(async (_text: string, _button: string | null) => ({ messageId: 42 }));
    const edit = vi.fn(async (_id: number, _text: string) => {});
    const board = new TimerBoard(
      { send, edit },
      undefined,
      {
        now: () => clock,
        setTimeout: (fn) => fired.push(fn),
        clearTimeout: () => {},
      },
      () => "t1",
    );
    const writeRunLog = vi.fn(async (_run: unknown) => ({ url: "https://notion.so/x" }));
    const answerPress = vi.fn(async (_id: string, _text: string) => {});
    const app = createApp(
      {
        ...base(),
        board,
        answerPress,
        complete: vi.fn(),
        readProtocol: vi.fn(),
        writeRunLog,
        sendAlert: vi.fn(),
      },
      new Limits(),
      () => clock,
    );
    const runNext = async () => {
      fired.shift()?.();
      await new Promise((r) => setTimeout(r, 0));
    };
    return { app, send, edit, writeRunLog, answerPress, runNext, advance: (ms: number) => (clock += ms) };
  }

  it("takes the duration from the label, not from the phone", async () => {
    const { app } = setup();
    const res = await post(app, "/api/timers", { ...HELD, endsAt: 1 });
    expect(await res.json()).toMatchObject({ timerKey: "1:0", endsAt: 1_000_000 + 600_000, taker: null });
    expect((await post(app, "/api/timers", { ...HELD, timerLabel: "gently" })).status).toBe(400);
    expect((await post(app, "/api/timers", { ...HELD, timerKey: "x" })).status).toBe(400);
  });

  it("sends the warning and the done alert with the button, then records who took it", async () => {
    const { app, send, edit, answerPress, runNext } = setup();
    await post(app, "/api/timers", HELD);
    await runNext();
    expect(send).toHaveBeenLastCalledWith(expect.stringContaining("ends in 1 min"), "t1");

    expect((await webhook(app, press("take:t1"))).status).toBe(200);
    expect(answerPress).toHaveBeenLastCalledWith("cb1", expect.stringContaining("Thanks"));
    expect(edit).toHaveBeenCalledWith(42, expect.stringContaining("Rina P. has it"));

    await runNext();
    // Already taken: the done alert names the taker and carries no button.
    expect(send).toHaveBeenLastCalledWith(expect.stringContaining("Rina P. has it"), null);

    const list = (await (await app.request("/api/timers/run-12345678")).json()) as {
      timers: { done: boolean; taker: { name: string } | null }[];
    };
    expect(list.timers[0]).toMatchObject({ done: true, taker: { name: "Rina P." } });
  });

  it("keeps the first taker and tells a second one who has it", async () => {
    const { app, answerPress } = setup();
    await post(app, "/api/timers", HELD);
    await webhook(app, press("take:t1"));
    const other = press("take:t1");
    other.callback_query.from = { first_name: "Budi", last_name: "" };
    await webhook(app, other);
    expect(answerPress).toHaveBeenLastCalledWith("cb1", "Rina P. already has this one.");
  });

  it("refuses a webhook without the secret and ignores other chats", async () => {
    const { app, answerPress } = setup();
    await post(app, "/api/timers", HELD);
    expect((await webhook(app, press("take:t1"), "wrong")).status).toBe(403);
    expect((await webhook(app, press("take:t1", -999))).status).toBe(200);
    expect(answerPress).not.toHaveBeenCalled();
  });

  it("adds who took a timer to the run log from the server's record", async () => {
    const { app, writeRunLog, advance } = setup();
    const steps = guardProtocol(
      [
        { text: "Add 200 µL buffer", source: "Add 200 µL buffer." },
        { text: "Incubate at 37 °C for 5 min", source: "Incubate at 37 °C for 5 min." },
      ],
      PROTOCOL,
    );
    let run = startRun("run-12345678", "Miniprep", steps, 1_000_000);
    run = next(run, 1_000_000).run;
    await post(app, "/api/timers", HELD);
    advance(30_000);
    await webhook(app, press("take:t1"));
    run = endRun(run, 1_700_000).run;
    // A taker the phone claims is ignored; only the board's record counts.
    await post(app, "/api/notion/run-log", {
      ...run,
      takes: [{ stepIndex: 0, label: "1 h", name: "Fake", at: 1 }],
    });
    expect(writeRunLog.mock.calls[0]?.[0]).toMatchObject({
      takes: [{ stepIndex: 1, label: "10 min", name: "Rina P.", at: 1_030_000 }],
    });
  });

  it("reports a failed Telegram send so the phone can alert instead", async () => {
    const { app, send, runNext } = setup();
    send.mockRejectedValueOnce(new Error("Telegram answered 403."));
    await post(app, "/api/timers", HELD);
    await runNext();
    const list = (await (await app.request("/api/timers/run-12345678")).json()) as {
      timers: { failed: string | null }[];
    };
    expect(list.timers[0]?.failed).toBe("Telegram answered 403.");
  });

  it("does not count Telegram's webhook calls against the per-client limit", async () => {
    const { app } = setup();
    for (let i = 0; i < 40; i += 1) expect((await webhook(app, { update_id: i })).status).toBe(200);
  });

  it("answers 503 when Telegram is not connected", async () => {
    const app = createApp({
      ...base(),
      telegram: { chatId: undefined, webhookSecret: undefined, ready: false },
      complete: vi.fn(),
      readProtocol: vi.fn(),
      writeRunLog: vi.fn(),
      sendAlert: vi.fn(),
    });
    expect((await post(app, "/api/timers", HELD)).status).toBe(503);
  });
});

describe("timer store", () => {
  it("keeps timers across a restart and drops ones that came due long ago", async () => {
    const { mkdtempSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const path = `${mkdtempSync(`${tmpdir()}/glov-`)}/timers.json`;
    const messenger = { send: vi.fn(async () => ({ messageId: 1 })), edit: vi.fn(async () => {}) };
    let clock = 0;
    const timers: (() => void)[] = [];
    const fake = {
      now: () => clock,
      setTimeout: (fn: () => void) => timers.push(fn),
      clearTimeout: () => {},
    };
    const alert = { runTitle: "PCR", stepNumber: 1, stepText: "Spin", timerLabel: "10 min" };
    const first = new TimerBoard(messenger, path, fake, () => "a1");
    first.start("run-12345678", "0:0", alert, 600);
    const second = new TimerBoard(messenger, path, fake, () => "a2");
    second.start("run-12345678", "1:0", alert, 600);

    clock = 60_000;
    const after = new TimerBoard(messenger, path, fake);
    after.load();
    // The second board overwrote the file with its own timer only.
    expect(after.forRun("run-12345678")).toMatchObject([{ timerKey: "1:0", done: false }]);

    clock = 600_000 + 11 * 60_000;
    const late = new TimerBoard(messenger, path, fake);
    late.load();
    expect(late.forRun("run-12345678")).toMatchObject([{ done: true }]);
  });
});

describe("lab code", () => {
  const app = () =>
    createApp({
      ...base(),
      complete: vi.fn(async () => "{}"),
      readProtocol: vi.fn(),
      writeRunLog: vi.fn(),
      sendAlert: vi.fn(async () => {}),
    });

  it("refuses Telegram and Notion routes without the right code", async () => {
    for (const path of ["/api/alert", "/api/timers", "/api/notion/protocol", "/api/notion/run-log"]) {
      expect((await post(app(), path, ALERT, null)).status).toBe(403);
      expect((await post(app(), path, ALERT, "wrong-code-99")).status).toBe(403);
    }
    expect((await post(app(), "/api/alert", ALERT)).status).toBe(200);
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
      writeRunLog: vi.fn(),
      sendAlert: vi.fn(),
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
