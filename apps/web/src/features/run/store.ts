// Keeps the active run across a page reload or the Even app closing the plugin. Written to both
// the Even host storage (when the page runs inside the Even app) and the webview's localStorage,
// and read from whichever has it: evenhub-simulator 0.9.5 accepts host writes but forgets them
// when it restarts, while its webview localStorage survives.

import type { Run } from "@app/core/runner";
import { getBridge } from "../../glasses/lens";

const KEY = "glovology.run.v1";

function local(value?: string): string {
  try {
    if (value === undefined) return localStorage.getItem(KEY) ?? "";
    if (value === "") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, value);
  } catch {
    // Private mode or blocked storage: the run still works, it just may not survive a reload.
  }
  return "";
}

async function write(value: string): Promise<void> {
  local(value);
  const bridge = await getBridge();
  await bridge?.setLocalStorage(KEY, value).catch(() => false);
}

async function read(): Promise<string> {
  const bridge = await getBridge();
  const fromHost = bridge ? await bridge.getLocalStorage(KEY).catch(() => "") : "";
  return fromHost || local();
}

/**
 * A stored value is used only if it still looks like a run. An ended run stays stored until its
 * log is saved or the scientist starts a new run, so a failed save never loses the record.
 */
export function readRun(raw: string): Run | null {
  if (!raw) return null;
  try {
    const run = JSON.parse(raw) as Partial<Run>;
    const ok =
      typeof run.id === "string" &&
      typeof run.protocolTitle === "string" &&
      Array.isArray(run.steps) &&
      run.steps.length > 0 &&
      typeof run.current === "number" &&
      run.current >= 0 &&
      run.current < run.steps.length &&
      typeof run.startedAt === "number" &&
      (run.endedAt === null || typeof run.endedAt === "number") &&
      Array.isArray(run.visits) &&
      Array.isArray(run.timers) &&
      Array.isArray(run.notes);
    if (!ok) return null;
    // Runs stored before sample counts existed run as written.
    return {
      ...(run as Run),
      samples: typeof run.samples === "number" ? run.samples : 1,
      marks: run.marks ?? [],
    };
  } catch {
    return null;
  }
}

export const runStore = {
  save: (run: Run) => write(JSON.stringify(run)),
  clear: () => write(""),
  load: async () => readRun(await read()),
};
