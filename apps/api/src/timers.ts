// Timers held by the server, so the Telegram alert fires on time even when the phone is locked or
// the Even app is closed. Each timer message carries an "I've Got It" button; the webhook records
// who took it, the phone reads that back for the lens, and the run log reads it from here (never
// from the phone).

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { alertText, type Taker, type TimerAlert, takenText } from "@app/core/alert";
import { WARN_BEFORE_MS } from "@app/core/runner";

export type HeldTimer = {
  /** Short random id, the callback data of the button. */
  id: string;
  runId: string;
  /** The runner's own timer id ("stepIndex:i"), so the phone can match it. */
  timerKey: string;
  alert: Omit<TimerAlert, "kind">;
  startedAt: number;
  endsAt: number;
  warned: boolean;
  done: boolean;
  /** Telegram message ids sent for this timer, so a take can update them. */
  messages: { messageId: number; kind: TimerAlert["kind"] }[];
  taker: Taker | null;
  /** Why the last Telegram send failed, or null; the phone then sends the alerts itself. */
  failed?: string | null;
};

/** What the phone and the run log see of a held timer. */
export type TimerStatus = Pick<HeldTimer, "timerKey" | "startedAt" | "endsAt" | "done" | "taker"> & {
  failed: string | null;
  stepNumber: number;
  label: string;
};

export type Messenger = {
  send: (text: string, buttonData: string | null) => Promise<{ messageId: number }>;
  edit: (messageId: number, text: string) => Promise<void>;
};

export class TimerLimit extends Error {}

const MAX_ACTIVE = 200;
const MAX_PER_RUN = 50;
/** Kept this long after the end so the run log can still read who took it. */
const KEEP_MS = 24 * 3600_000;
/** A timer that came due while the server was down is still sent if it is this fresh. */
const LATE_OK_MS = 10 * 60_000;

type Clock = {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
};

const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, Math.min(ms, 2 ** 31 - 1)),
  clearTimeout: (h) => clearTimeout(h as NodeJS.Timeout),
};

export class TimerBoard {
  private timers = new Map<string, HeldTimer>();
  private handles = new Map<string, unknown>();

  constructor(
    private messenger: Messenger,
    private storePath: string | undefined,
    private clock: Clock = realClock,
    private newId: () => string = () => crypto.randomUUID().replace(/-/g, "").slice(0, 16),
  ) {}

  /** Reads timers kept across a restart and schedules the ones still running. */
  load(): void {
    if (!this.storePath) return;
    let saved: HeldTimer[] = [];
    try {
      saved = JSON.parse(readFileSync(this.storePath, "utf8")) as HeldTimer[];
    } catch {
      return;
    }
    const now = this.clock.now();
    for (const t of saved) {
      if (now - t.endsAt > KEEP_MS) continue;
      // Too late to be useful: mark it done without a message.
      if (!t.done && now - t.endsAt > LATE_OK_MS) t.done = t.warned = true;
      this.timers.set(t.id, t);
      this.schedule(t);
    }
  }

  start(runId: string, timerKey: string, alert: Omit<TimerAlert, "kind">, seconds: number): TimerStatus {
    this.prune();
    const existing = [...this.timers.values()].find(
      (t) => t.runId === runId && t.timerKey === timerKey && !t.done,
    );
    if (existing) return status(existing);
    const active = [...this.timers.values()].filter((t) => !t.done);
    if (active.length >= MAX_ACTIVE) throw new TimerLimit("The server is holding too many timers right now.");
    if ([...this.timers.values()].filter((t) => t.runId === runId).length >= MAX_PER_RUN)
      throw new TimerLimit("This run has started too many timers.");
    const now = this.clock.now();
    const durationMs = seconds * 1000;
    const timer: HeldTimer = {
      id: this.newId(),
      runId,
      timerKey,
      alert,
      startedAt: now,
      endsAt: now + durationMs,
      warned: durationMs <= WARN_BEFORE_MS,
      done: false,
      messages: [],
      taker: null,
    };
    this.timers.set(timer.id, timer);
    this.schedule(timer);
    this.save();
    return status(timer);
  }

  forRun(runId: string): TimerStatus[] {
    return [...this.timers.values()].filter((t) => t.runId === runId).map(status);
  }

  /** Records the first person to press the button; later presses keep the first taker. */
  async take(id: string, taker: Taker): Promise<{ taken: boolean; by: string } | null> {
    const timer = this.timers.get(id);
    if (!timer) return null;
    if (timer.taker) return { taken: false, by: timer.taker.name };
    timer.taker = taker;
    this.save();
    await Promise.allSettled(
      timer.messages.map((m) =>
        this.messenger.edit(m.messageId, takenText({ ...timer.alert, kind: m.kind }, taker.name)),
      ),
    );
    return { taken: true, by: taker.name };
  }

  private schedule(timer: HeldTimer): void {
    const old = this.handles.get(timer.id);
    if (old !== undefined) this.clock.clearTimeout(old);
    if (timer.done) return;
    const fireAt = timer.warned ? timer.endsAt : timer.endsAt - WARN_BEFORE_MS;
    const handle = this.clock.setTimeout(
      () => void this.fire(timer.id),
      Math.max(0, fireAt - this.clock.now()),
    );
    this.handles.set(timer.id, handle);
  }

  private async fire(id: string): Promise<void> {
    const timer = this.timers.get(id);
    if (!timer || timer.done) return;
    const kind: TimerAlert["kind"] = timer.warned ? "done" : "warning";
    if (kind === "warning") timer.warned = true;
    else timer.done = true;
    this.save();
    this.schedule(timer);
    const alert = { ...timer.alert, kind };
    const text = timer.taker ? takenText(alert, timer.taker.name) : alertText(alert);
    try {
      const sent = await this.messenger.send(text, timer.taker ? null : timer.id);
      timer.messages.push({ messageId: sent.messageId, kind });
      timer.failed = null;
      this.save();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`Timer ${timer.id} alert failed:`, message);
      timer.failed = message;
      this.save();
    }
  }

  private prune(): void {
    const now = this.clock.now();
    for (const [id, t] of this.timers) if (t.done && now - t.endsAt > KEEP_MS) this.timers.delete(id);
  }

  private save(): void {
    if (!this.storePath) return;
    try {
      mkdirSync(dirname(this.storePath), { recursive: true });
      const tmp = `${this.storePath}.tmp`;
      writeFileSync(tmp, JSON.stringify([...this.timers.values()]));
      renameSync(tmp, this.storePath);
    } catch (err) {
      console.error("Timer store not saved:", err instanceof Error ? err.message : err);
    }
  }
}

function status(t: HeldTimer): TimerStatus {
  return {
    timerKey: t.timerKey,
    stepNumber: t.alert.stepNumber,
    label: t.alert.timerLabel,
    startedAt: t.startedAt,
    endsAt: t.endsAt,
    done: t.done,
    taker: t.taker,
    failed: t.failed ?? null,
  };
}
