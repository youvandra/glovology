// "Connect Notion": the user signs in to Notion and picks the pages Glovology may use. Notion's
// public-integration OAuth: send the user to /oauth/authorize, then trade the code for a token.

export type NotionOAuthConfig = { clientId: string; clientSecret: string; redirectUri: string };

export type NotionGrant = { accessToken: string; workspaceName: string };

export class NotionOAuthFailed extends Error {}

export type NotionOAuth = {
  authorizeUrl: (state: string) => string;
  exchange: (code: string) => Promise<NotionGrant>;
};

export function createNotionOAuth(config: NotionOAuthConfig, fetcher: typeof fetch = fetch): NotionOAuth {
  return {
    authorizeUrl(state) {
      const q = new URLSearchParams({
        client_id: config.clientId,
        response_type: "code",
        owner: "user",
        redirect_uri: config.redirectUri,
        state,
      });
      return `https://api.notion.com/v1/oauth/authorize?${q}`;
    },
    async exchange(code) {
      const basic = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64");
      const res = await fetcher("https://api.notion.com/v1/oauth/token", {
        method: "POST",
        headers: { authorization: `Basic ${basic}`, "content-type": "application/json" },
        body: JSON.stringify({ grant_type: "authorization_code", code, redirect_uri: config.redirectUri }),
        signal: AbortSignal.timeout(20_000),
      });
      const data = (await res.json().catch(() => ({}))) as { access_token?: string; workspace_name?: string };
      if (!res.ok || !data.access_token) throw new NotionOAuthFailed(`Notion answered ${res.status}.`);
      return { accessToken: data.access_token, workspaceName: data.workspace_name ?? "Notion" };
    },
  };
}

/**
 * Connections waiting for the app that asked for them. The app opens the sign-in with a random
 * pair id, then collects the sealed connection once; entries expire after 10 minutes.
 */
export class PairBox {
  private items = new Map<string, { value: { connection: string; workspace: string }; until: number }>();

  constructor(
    private readonly ttlMs = 10 * 60_000,
    private readonly max = 1_000,
  ) {}

  put(pair: string, value: { connection: string; workspace: string }, now: number): void {
    this.sweep(now);
    if (this.items.size >= this.max) return;
    this.items.set(pair, { value, until: now + this.ttlMs });
  }

  /** The connection for this pair, once; null while the user is still signing in. */
  take(pair: string, now: number): { connection: string; workspace: string } | null {
    const item = this.items.get(pair);
    if (!item || item.until < now) return null;
    this.items.delete(pair);
    return item.value;
  }

  private sweep(now: number): void {
    for (const [k, v] of this.items) if (v.until < now) this.items.delete(k);
  }
}
