// What every route gets: the services it may call and a way to take one call from a daily cap.

import type { Route } from "../middleware/rate-limit";
import type { complete } from "../services/llm";
import type { readPhoto, transcribe } from "../services/media";
import type { readProtocol, writeRunLog } from "../services/notion";

/** The outside world, passed in so tests swap each service for a stand-in. */
export type Deps = {
  complete: typeof complete;
  readProtocol: typeof readProtocol;
  writeRunLog: typeof writeRunLog;
  transcribe: typeof transcribe;
  readPhoto: typeof readPhoto;
  /** The lab's join code; undefined keeps the Notion, voice and photo routes closed. */
  labCode: string | undefined;
};

export type RouteContext = {
  deps: Deps;
  /** Takes one call from the route's daily cap, or throws DailyCapReached with this message. */
  daily: (route: Route, message: string) => void;
};

/** Longest protocol one run takes, pasted or read from a photo. */
export const MAX_PROTOCOL_CHARS = 30_000;
