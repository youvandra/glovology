import { guardProtocol } from "@app/core/guard";
import { endRun, startRun } from "@app/core/runner";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app";
import { createNotionOAuth, NotionOAuthFailed, PairBox } from "./services/notion-oauth";
import { createSealer } from "./services/seal";

const KEY = "a".repeat(64);
const PAIR = "0123456789abcdef0123456789abcdef";
const PROTOCOL = "1. Add 200 µL buffer.";

function setup(
  exchange = vi.fn(async (_code: string) => ({ accessToken: "ntn_user", workspaceName: "Rina's Lab" })),
) {
  let clock = 1_000_000;
  const sealer = createSealer(KEY);
  const readProtocol = vi.fn(async (_url: string, _auth?: { token: string }) => ({
    title: "T",
    text: PROTOCOL,
  }));
  const writeRunLog = vi.fn(async (_run: unknown, _auth?: { token: string }) => ({
    url: "https://notion.so/log",
  }));
  const oauth = {
    authorizeUrl: (state: string) => `https://api.notion.com/v1/oauth/authorize?state=${state}`,
    exchange,
  };
  const app = createApp({
    complete: vi.fn(),
    readProtocol,
    writeRunLog,
    transcribe: vi.fn(),
    readPhoto: vi.fn(),
    labCode: "bench-code-42",
    notionConnect: { oauth, sealer, pairs: new PairBox() },
    now: () => clock,
  });
  const signIn = async () => {
    const start = await app.request(`/api/notion/connect?pair=${PAIR}`);
    const state = new URL(start.headers.get("location") ?? "").searchParams.get("state") ?? "";
    return app.request(`/api/notion/callback?code=abc&state=${encodeURIComponent(state)}`);
  };
  return { app, sealer, readProtocol, writeRunLog, exchange, signIn, advance: (ms: number) => (clock += ms) };
}

const post = (app: ReturnType<typeof createApp>, path: string, body: unknown, connection?: string) =>
  app.request(path, {
    method: "POST",
    body: JSON.stringify(body),
    headers: {
      "content-type": "application/json",
      ...(connection ? { "x-notion-connection": connection } : {}),
    },
  });

describe("Connect Notion", () => {
  it("signs in, hands the sealed connection to the app once, and uses the user's own token", async () => {
    const { app, readProtocol, writeRunLog, signIn } = setup();
    expect((await app.request(`/api/notion/pair/${PAIR}`)).status).toBe(404);
    const done = await signIn();
    expect(done.status).toBe(200);
    expect(await done.text()).toContain("Rina&#39;s Lab");

    const pair = (await (await app.request(`/api/notion/pair/${PAIR}`)).json()) as {
      connection: string;
      workspace: string;
    };
    expect(pair.workspace).toBe("Rina's Lab");
    expect(pair.connection).not.toContain("ntn_user");
    expect((await app.request(`/api/notion/pair/${PAIR}`)).status).toBe(404);

    // No lab code needed with the user's own Notion; the token reaches the service unsealed.
    expect((await post(app, "/api/notion/protocol", { url: "x" }, pair.connection)).status).toBe(200);
    expect(readProtocol).toHaveBeenLastCalledWith("x", { token: "ntn_user" });
    const steps = guardProtocol([{ text: "Add 200 µL buffer", source: "Add 200 µL buffer." }], PROTOCOL);
    const run = endRun(startRun("r1", "T", steps, 1_000), 61_000).run;
    expect((await post(app, "/api/notion/run-log", run, pair.connection)).status).toBe(200);
    expect(writeRunLog.mock.calls[0]?.[1]).toEqual({ token: "ntn_user" });
  });

  it("refuses an altered connection, and still needs the lab code without one", async () => {
    const { app, sealer, readProtocol } = setup();
    const forged = `${sealer.seal({ v: 1, t: "ntn_user", w: "x" }).slice(0, -2)}AA`;
    expect((await post(app, "/api/notion/protocol", { url: "x" }, forged)).status).toBe(401);
    expect((await post(app, "/api/notion/protocol", { url: "x" })).status).toBe(403);
    expect(readProtocol).not.toHaveBeenCalled();
  });

  it("refuses an expired or forged sign-in state and a bad pair id", async () => {
    const { app, advance, exchange } = setup();
    const start = await app.request(`/api/notion/connect?pair=${PAIR}`);
    const state = new URL(start.headers.get("location") ?? "").searchParams.get("state") ?? "";
    advance(11 * 60_000);
    expect(
      (await app.request(`/api/notion/callback?code=abc&state=${encodeURIComponent(state)}`)).status,
    ).toBe(400);
    expect((await app.request("/api/notion/callback?code=abc&state=nope")).status).toBe(400);
    expect((await app.request("/api/notion/connect?pair=short")).status).toBe(400);
    expect(exchange).not.toHaveBeenCalled();
  });

  it("says so in the tab when Notion refuses the code", async () => {
    const { signIn } = setup(
      vi.fn(async () => Promise.reject(new NotionOAuthFailed("Notion answered 400."))),
    );
    const res = await signIn();
    expect(res.status).toBe(503);
    expect(await res.text()).toContain("Notion answered 400.");
  });
});

describe("Notion OAuth", () => {
  it("asks for the user's pages and trades the code with the client secret", async () => {
    const fetcher = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      Response.json({ access_token: "ntn_x", workspace_name: "Lab" }),
    );
    const oauth = createNotionOAuth(
      { clientId: "cid", clientSecret: "sec", redirectUri: "https://glovology.web.id/api/notion/callback" },
      fetcher as unknown as typeof fetch,
    );
    const url = new URL(oauth.authorizeUrl("st"));
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: "cid",
      owner: "user",
      state: "st",
    });
    expect(await oauth.exchange("code1")).toEqual({ accessToken: "ntn_x", workspaceName: "Lab" });
    const init = fetcher.mock.calls[0]?.[1];
    expect(new Headers(init?.headers).get("authorization")).toBe(
      `Basic ${Buffer.from("cid:sec").toString("base64")}`,
    );
    expect(JSON.parse(String(init?.body))).toMatchObject({ grant_type: "authorization_code", code: "code1" });
  });

  it("seals with a key only the server has", () => {
    const a = createSealer(KEY);
    const b = createSealer("b".repeat(64));
    const blob = a.seal({ t: "secret" });
    expect(a.open(blob)).toEqual({ t: "secret" });
    expect(b.open(blob)).toBeNull();
    expect(a.open("garbage")).toBeNull();
  });
});
