// Drives one run: the clock, glasses input, the lens, Telegram alerts and the Notion log.
// The run itself lives in @app/core/runner; this hook only wires it to the outside world.

import { alertText, type TimerAlert } from "@app/core/alert";
import {
  addNote,
  back,
  type Effect,
  endRun,
  formatClock,
  markTaken,
  next,
  type Result,
  type Run,
  type RunStep,
  setHeld,
  startRun,
  startTimers,
  tick,
  undoNote,
} from "@app/core/runner";
import { useCallback, useEffect, useRef, useState } from "react";
import { MENU } from "../../glasses/input";
import { getLens, type Lens } from "../../glasses/lens";
import { TiltDetector } from "../../glasses/tilt";
import { type LensMode, type LensView, lensView } from "../../glasses/view";
import { VoiceClip } from "../../glasses/voice";
import { api } from "../../lib/api";
import { runStore } from "./store";

const TICK_MS = 500;
/** The note a long press on the glasses adds when no words come with it. */
export const FLAG_NOTE = "Deviation flagged on the lens";
/** Prefix of a note spoken on the glasses, so the record shows where it came from. */
export const VOICE_PREFIX = "Voice: ";

/** Voice note state, shown on the lens footer while it lasts. */
export type VoiceState = { phase: "idle" } | { phase: "listening"; since: number } | { phase: "saving" };
/** How often the phone asks the server who took a held timer. */
const TAKER_POLL_MS = 4_000;
const SOURCE_VISIBLE_MS = 6_000;

function alertOf(r: Run, t: Run["timers"][number]): Omit<TimerAlert, "kind"> {
  return {
    runTitle: r.protocolTitle,
    stepNumber: t.stepIndex + 1,
    stepText: r.steps[t.stepIndex]?.text ?? "",
    timerLabel: t.label,
  };
}

export type Outbox = { at: number; text: string; ok: boolean; error?: string };

/** Starts a new run from approved steps, or picks up `resume` where it was left. */
export function useRun(title: string, steps: RunStep[], samples: number, resume?: Run) {
  const [run, setRun] = useState<Run>(
    () => resume ?? startRun(crypto.randomUUID(), title, steps, Date.now(), samples),
  );
  const [now, setNow] = useState(() => Date.now());
  const [mode, setMode] = useState<LensMode>("step");
  const [onGlasses, setOnGlasses] = useState(false);
  const [outbox, setOutbox] = useState<Outbox[]>([]);
  const [logUrl, setLogUrl] = useState<string | null>(null);
  const [logError, setLogError] = useState<string | null>(null);
  const runRef = useRef(run);
  const lastTick = useRef(Date.now());
  const [headDown, setHeadDown] = useState(false);
  const [voice, setVoice] = useState<VoiceState>({ phase: "idle" });
  const [voiceError, setVoiceError] = useState<string | null>(null);
  // Off the head, nothing is drawn; on again, every line is sent fresh.
  const [wearing, setWearing] = useState(true);
  const tiltRef = useRef(new TiltDetector());
  const lensRef = useRef<Lens | null>(null);

  // The ended run stays stored until Notion has it; only then is it cleared.
  const [saving, setSaving] = useState(false);
  const logged = useRef(false);
  const saveLog = useCallback((ended: Run) => {
    setSaving(true);
    setLogError(null);
    api
      .runLog(ended)
      .then((r) => {
        logged.current = true;
        setLogUrl(r.url);
        return runStore.clear();
      })
      .catch((e: Error) => setLogError(e.message))
      .finally(() => setSaving(false));
  }, []);

  // A run that ended before a reload has no saved log yet: try again once on open.
  const retried = useRef(false);
  useEffect(() => {
    if (retried.current || !resume || resume.endedAt === null) return;
    retried.current = true;
    saveLog(resume);
  }, [resume, saveLog]);

  // Timers the server holds send their own alerts; the phone sends only for the rest (no server,
  // Telegram off, the hand-over failed, or the server reports a failed send). The held flag is
  // part of the stored run, so a reload never sends an alert the server already sends.
  const update = useCallback((fn: (r: Run) => Run) => {
    const next = fn(runRef.current);
    if (next === runRef.current) return;
    runRef.current = next;
    setRun(next);
  }, []);
  const holdNew = useCallback(
    (before: Run, after: Run) => {
      const known = new Set(before.timers.map((t) => t.id));
      for (const t of after.timers) {
        if (known.has(t.id) || t.done) continue;
        api
          .holdTimer({ ...alertOf(after, t), runId: after.id, timerKey: t.id })
          .then(() => update((r) => setHeld(r, t.id, true)))
          .catch(() => {});
      }
    },
    [update],
  );

  const handleEffects = useCallback(
    (effects: Effect[]) => {
      for (const effect of effects) {
        if ((effect.type === "timer_warning" || effect.type === "timer_done") && !effect.timer.held) {
          const r = runRef.current;
          const alert: TimerAlert = {
            kind: effect.type === "timer_warning" ? "warning" : "done",
            ...alertOf(r, effect.timer),
          };
          const text = alertText(alert);
          api
            .alert(alert)
            .then(() => setOutbox((o) => [...o, { at: Date.now(), text, ok: true }]))
            .catch((e: Error) =>
              setOutbox((o) => [...o, { at: Date.now(), text, ok: false, error: e.message }]),
            );
        }
        if (effect.type === "run_ended") saveLog(effect.run);
      }
    },
    [saveLog],
  );

  const apply = useCallback(
    (fn: (r: Run, t: number) => Result) => {
      const before = runRef.current;
      const result = fn(before, Date.now());
      runRef.current = result.run;
      setRun(result.run);
      if (result.run.timers.length > before.timers.length) holdNew(before, result.run);
      handleEffects(result.effects);
    },
    [handleEffects, holdNew],
  );

  const actions = {
    next: () => apply(next),
    back: () => {
      const last = runRef.current.notes.at(-1);
      // While a note can still be undone, double tap undoes it instead of going back.
      if (last && Date.now() <= last.undoUntil) apply(undoNote);
      else apply(back);
    },
    startTimers: () => apply(startTimers),
    note: (text: string, stepIndex?: number) => apply((r, t) => addNote(r, text, t, stepIndex)),
    undo: () => apply(undoNote),
    end: () => apply(endRun),
    showSource: () => {
      setMode("source");
      setTimeout(() => setMode("step"), SOURCE_VISIBLE_MS);
    },
  };
  const actionsRef = useRef(actions);
  actionsRef.current = actions;

  // Clock.
  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now();
      apply((r) => tick(r, t, lastTick.current));
      lastTick.current = t;
      setNow(t);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [apply]);

  // Who took a timer from Telegram. Polls only while a timer is running or just finished, and
  // learns after a reload which timers the server already holds.
  const reported = useRef(new Set<string>());
  const timerCount = run.timers.length;
  const pollUntil = Math.max(0, ...run.timers.map((t) => t.endsAt)) + 120_000;
  const polling = timerCount > 0 && now < pollUntil;
  useEffect(() => {
    if (!polling) return;
    let stopped = false;
    const poll = () => {
      api
        .heldTimers(runRef.current.id)
        .then((list) => {
          if (stopped) return;
          update((start) => {
            let r = start;
            for (const t of list) {
              // A send the server could not make falls back to the phone for what is left.
              r = setHeld(r, t.timerKey, t.failed === null);
              if (t.taker) r = markTaken(r, t.timerKey, t.taker);
            }
            return r;
          });
          const failed = list.find((t) => t.failed !== null && !reported.current.has(t.timerKey));
          if (failed) {
            reported.current.add(failed.timerKey);
            setOutbox((o) => [...o, { at: Date.now(), text: "", ok: false, error: failed.failed ?? "" }]);
          }
        })
        .catch(() => {});
    };
    poll();
    const id = setInterval(poll, TAKER_POLL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [polling, update]);

  // Glasses.
  useEffect(() => {
    let off: (() => void) | undefined;
    let offImu: (() => void) | undefined;
    let offWear: (() => void) | undefined;
    let offAudio: (() => void) | undefined;
    let clip: VoiceClip | null = null;
    let heldAt = 0;
    let cancelled = false;

    // Hold: the step is flagged and the glasses mic records until release (or the length cap).
    // A short hold, a refused mic or a failed transcription leaves the plain flag.
    const startVoice = (lens: Lens) => {
      if (clip) return;
      clip = new VoiceClip();
      heldAt = runRef.current.current;
      setVoice({ phase: "listening", since: Date.now() });
      lens.mic(true).then((ok) => {
        if (!ok) stopVoice(lens);
      });
    };
    const stopVoice = (lens: Lens) => {
      const done = clip;
      if (!done) return;
      clip = null;
      lens.mic(false);
      const step = heldAt;
      const wav = done.toWav();
      const flag = () => actionsRef.current.note(FLAG_NOTE, step);
      if (!wav) {
        setVoice({ phase: "idle" });
        flag();
        return;
      }
      setVoice({ phase: "saving" });
      api
        .voice(wav)
        .then((text) => {
          setVoiceError(null);
          if (text) actionsRef.current.note(`${VOICE_PREFIX}${text}`, step);
          else flag();
        })
        .catch((e: unknown) => {
          setVoiceError(e instanceof Error ? e.message : "The voice note was not saved.");
          flag();
        })
        .finally(() => setVoice({ phase: "idle" }));
    };
    getLens().then((lens) => {
      if (!lens || cancelled) return;
      lensRef.current = lens;
      setOnGlasses(true);
      off = lens.onAction((action) => {
        const a = actionsRef.current;
        if (action.type === "release") return stopVoice(lens);
        // A tap while the lens is hidden only brings it back, and re-learns head-up.
        if (tiltRef.current.hidden && action.type !== "menu") {
          tiltRef.current.reset();
          setHeadDown(false);
          return;
        }
        if (action.type === "next") a.next();
        else if (action.type === "back") a.back();
        else if (action.type === "timers") a.startTimers();
        else if (action.type === "source") a.showSource();
        else if (action.type === "hold") startVoice(lens);
        else if (action.type === "menu") {
          if (action.id === MENU.startTimers) a.startTimers();
          if (action.id === MENU.undoNote) a.undo();
          if (action.id === MENU.endRun) a.end();
        }
      });
      offAudio = lens.onAudio((pcm) => {
        if (clip && !clip.add(pcm)) stopVoice(lens);
      });
      offWear = lens.onWear((on) => {
        if (on) lens.invalidate();
        setWearing(on);
      });
      const tilt = tiltRef.current;
      offImu = lens.onImu((sample) => {
        if (tilt.feed(sample)) setHeadDown(tilt.hidden);
      });
    });
    return () => {
      cancelled = true;
      off?.();
      offImu?.();
      offWear?.();
      offAudio?.();
    };
  }, []);

  // Survive a reload: save whenever the run's content changes. The ended run is saved too and
  // cleared by saveLog once Notion has it, or by New Run.
  const saved = useRef("");
  useEffect(() => {
    // Timers keep ticking after the end; once the log is saved nothing is written back.
    if (logged.current) return;
    const json = JSON.stringify(run);
    if (json === saved.current) return;
    saved.current = json;
    runStore.save(run);
  }, [run]);

  const view = withVoice(lensView(run, now, headDown ? "hidden" : mode), voice, now);
  const viewRef = useRef(view);
  viewRef.current = view;
  // Redraw only when a line changes; the key is the four lines joined.
  const viewKey = `${view.header}\n${view.body}\n${view.next}\n${view.footer}\n${view.plate?.done ?? ""}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: viewKey is the change signal for viewRef.
  useEffect(() => {
    if (!wearing) return;
    lensRef.current?.draw(viewRef.current).catch(() => setOnGlasses(false));
  }, [viewKey, onGlasses, wearing]);

  const retrySave = () => saveLog(runRef.current);
  return {
    run,
    now,
    view,
    headDown,
    onGlasses,
    outbox,
    heldCount: run.timers.filter((t) => t.held).length,
    logUrl,
    logError,
    saving,
    retrySave,
    actions,
    voice,
    voiceError,
  };
}

/** While a voice note is recorded or saved, the footer says so and how to finish it. */
function withVoice(view: LensView, voice: VoiceState, now: number): LensView {
  if (voice.phase === "idle") return view;
  const footer =
    voice.phase === "listening"
      ? `REC ${formatClock(now - voice.since)}  ·  Release to save note`
      : "Saving voice note…";
  return { ...view, footer };
}
