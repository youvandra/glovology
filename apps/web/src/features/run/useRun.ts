// Drives one run: the clock, glasses input, the lens, Telegram alerts and the Notion log.
// The run itself lives in @app/core/runner; this hook only wires it to the outside world.

import { alertText, type TimerAlert } from "@app/core/alert";
import type { GuardedStep } from "@app/core/guard";
import {
  addNote,
  back,
  type Effect,
  endRun,
  next,
  type Result,
  type Run,
  startRun,
  startTimers,
  tick,
  undoNote,
} from "@app/core/runner";
import { useCallback, useEffect, useRef, useState } from "react";
import { MENU } from "../../glasses/input";
import { getLens, type Lens } from "../../glasses/lens";
import { TiltDetector } from "../../glasses/tilt";
import { type LensMode, lensView } from "../../glasses/view";
import { api } from "../../lib/api";
import { runStore } from "./store";

const TICK_MS = 500;
const SOURCE_VISIBLE_MS = 6_000;

export type Outbox = { at: number; text: string; ok: boolean };

/** Starts a new run from approved steps, or picks up `resume` where it was left. */
export function useRun(title: string, steps: GuardedStep[], resume?: Run) {
  const [run, setRun] = useState<Run>(
    () => resume ?? startRun(crypto.randomUUID(), title, steps, Date.now()),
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

  const handleEffects = useCallback(
    (effects: Effect[]) => {
      for (const effect of effects) {
        if (effect.type === "timer_warning" || effect.type === "timer_done") {
          const r = runRef.current;
          const alert: TimerAlert = {
            kind: effect.type === "timer_warning" ? "warning" : "done",
            runTitle: r.protocolTitle,
            stepNumber: effect.timer.stepIndex + 1,
            stepText: r.steps[effect.timer.stepIndex]?.text ?? "",
            timerLabel: effect.timer.label,
          };
          const text = alertText(alert);
          api
            .alert(alert)
            .then(() => setOutbox((o) => [...o, { at: Date.now(), text, ok: true }]))
            .catch(() => setOutbox((o) => [...o, { at: Date.now(), text, ok: false }]));
        }
        if (effect.type === "run_ended") saveLog(effect.run);
      }
    },
    [saveLog],
  );

  const apply = useCallback(
    (fn: (r: Run, t: number) => Result) => {
      const result = fn(runRef.current, Date.now());
      runRef.current = result.run;
      setRun(result.run);
      handleEffects(result.effects);
    },
    [handleEffects],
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
    note: (text: string) => apply((r, t) => addNote(r, text, t)),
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

  // Glasses.
  useEffect(() => {
    let off: (() => void) | undefined;
    let offImu: (() => void) | undefined;
    let cancelled = false;
    getLens().then((lens) => {
      if (!lens || cancelled) return;
      lensRef.current = lens;
      setOnGlasses(true);
      off = lens.onAction((action) => {
        const a = actionsRef.current;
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
        else if (action.type === "menu") {
          if (action.id === MENU.startTimers) a.startTimers();
          if (action.id === MENU.undoNote) a.undo();
          if (action.id === MENU.endRun) a.end();
        }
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

  const view = lensView(run, now, headDown ? "hidden" : mode);
  const viewRef = useRef(view);
  viewRef.current = view;
  // Redraw only when a line changes; the key is the three lines joined.
  const viewKey = `${view.header}\n${view.body}\n${view.footer}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: viewKey is the change signal for viewRef.
  useEffect(() => {
    lensRef.current?.draw(viewRef.current).catch(() => setOnGlasses(false));
  }, [viewKey, onGlasses]);

  const retrySave = () => saveLog(runRef.current);
  return { run, now, view, headDown, onGlasses, outbox, logUrl, logError, saving, retrySave, actions };
}
