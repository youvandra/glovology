// The user's own Notion connection: a sealed blob from the server (only the server can read it)
// and the workspace name to show. Kept on this phone; sent with every Notion call.

const KEY = "glovology.notion.v1";
const PENDING_KEY = "glovology.notion-pending.v1";
/** How long a started sign-in is worth waiting for, matching the server's pairing window. */
const PENDING_MS = 10 * 60_000;

export type NotionConnection = { connection: string; workspace: string };

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Blocked storage: the connection lasts until the page closes.
  }
}

export const notionConnection = {
  read: () => read<NotionConnection>(KEY),
  save: (value: NotionConnection | null) => write(KEY, value),
  /** A sign-in started on this phone and not yet collected, so a reload keeps waiting for it. */
  pending(now = Date.now()): string | null {
    const p = read<{ pair: string; at: number }>(PENDING_KEY);
    return p && now - p.at < PENDING_MS ? p.pair : null;
  },
  setPending: (pair: string | null) => write(PENDING_KEY, pair ? { pair, at: Date.now() } : null),
};

/** 16 random bytes as hex: the id that ties the browser sign-in back to this phone. */
export function newPair(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
}
