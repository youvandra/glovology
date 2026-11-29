// What every route gets: the services it may call and a way to take one call from a daily cap.

import type { Route } from "../middleware/rate-limit";
import type { complete } from "../services/llm";
import type { readPhoto, transcribe } from "../services/media";
import type { readProtocol, writeRunLog } from "../services/notion";
import type { NotionOAuth, PairBox } from "../services/notion-oauth";
import type { Sealer } from "../services/seal";

/** The outside world, passed in so tests swap each service for a stand-in. */
export type Deps = {
  complete: typeof complete;
  readProtocol: typeof readProtocol;
  writeRunLog: typeof writeRunLog;
  transcribe: typeof transcribe;
  readPhoto: typeof readPhoto;
  /** The lab's join code; undefined keeps the lab routes closed. */
  labCode: string | undefined;
  /** "Connect Notion", or null when the server has no public integration set. */
  notionConnect: { oauth: NotionOAuth; sealer: Sealer; pairs: PairBox } | null;
  now: () => number;
};

export type RouteContext = {
  deps: Deps;
  /**
   * Takes one call from the route's daily cap, or throws DailyCapReached with this message. With a
   * user's own Notion connection as `key`, the call counts against that connection only.
   */
  daily: (route: Route, message: string, key?: string) => void;
};

/** Longest protocol one run takes, pasted or read from a photo. */
export const MAX_PROTOCOL_CHARS = 30_000;
