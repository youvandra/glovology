import { readLabCode } from "../../lib/lab-code";
import { notionConnection } from "../../lib/notion-connection";
// Drives one run: the clock, glasses input, the lens and the Notion log.
// The run itself lives in @app/core/runner; this hook only wires it to the outside world.

import {
  addNote,
  back,
  type Effect,
  endRun,
  formatClock,
  next,
  type Result,
  type Run,
  type RunStep,
  startRun,
  tick,
  undoNote,
} from "@app/core/runner";
import { useCallback, useEffect, useRef, useState } from "react";
import { MENU } from "../../glasses/input";
import { getLens, type Lens } from "../../glasses/lens";
import { type LensView, lensView } from "../../glasses/view";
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

/** Starts a new run from approved steps, or picks up `resume` where it was left. */
export function useRun(title: string, steps: RunStep[], samples: number, resume?: Run) {
  const [run, setRun] = useState<Run>(
    () => resume ?? startRun(crypto.randomUUID(), title, steps, Date.now(), samples),
  );
  const [now, setNow] = useState(() => Date.now());
  const [onGlasses, setOnGlasses] = useState(false);
  const [logUrl, setLogUrl] = useState<string | null>(null);
  const [logError, setLogError] = useState<string | null>(null);
  /** No Notion to save to yet: the end screen asks to connect instead of showing a failure. */
  const [needsNotion, setNeedsNotion] = useState(false);
  const runRef = useRef(run);
  const lastTick = useRef(Date.now());
  const [voice, setVoice] = useState<VoiceState>({ phase: "idle" });
  const [voiceError, setVoiceError] = useState<string | null>(null);
  // Off the head, nothing is drawn; on again, every line is sent fresh.
  const [wearing, setWearing] = useState(true);
  const lensRef = useRef<Lens | null>(null);
  /** Finishes a voice note being recorded or saved; End Run waits for it so the note is in the log. */
  const finishVoice = useRef<(() => Promise<void>) | null>(null);

  // The ended run stays stored until Notion has it; only then is it cleared.
  const [saving, setSaving] = useState(false);
  const logged = useRef(false);
  const saveLog = useCallback((ended: Run) => {
    setLogError(null);
    const canSave = notionConnection.read() !== null || readLabCode() !== "";
    setNeedsNotion(!canSave);
    if (!canSave) return;
    setSaving(true);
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

  // A timer's warning and its end buzz the phone in the lab coat; the lens footer shows both.
  const handleEffects = useCallback(
    (effects: Effect[]) => {
      for (const effect of effects) {
        // After End Run, leftover timers stay silent.
        const live = runRef.current.endedAt === null;
        if (live && effect.type === "timer_warning") buzz([200]);
        if (live && effect.type === "timer_done") buzz([300, 150, 300, 150, 300]);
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
    note: (text: string, stepIndex?: number) => apply((r, t) => addNote(r, text, t, stepIndex)),
    undo: () => apply(undoNote),
    end: () => {
      const pending = finishVoice.current?.();
      if (pending) pending.finally(() => apply(endRun));
      else apply(endRun);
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
    let offWear: (() => void) | undefined;
    let offAudio: (() => void) | undefined;
    let clip: VoiceClip | null = null;
    let heldAt = 0;
    let cancelled = false;
    /** The transcription in flight, if any. */
    let saving: Promise<void> | null = null;

    // Hold: the step is flagged and the glasses mic records until release (or the length cap).
    // A short hold, a refused mic or a failed transcription leaves the plain flag.
    const startVoice = (lens: Lens) => {
      if (clip) return;
      clip = new VoiceClip();
      heldAt = runRef.current.current;
      setVoice({ phase: "listening", since: Date.now() });
      lens.mic(true).then((ok) => {
        // A very short hold may already be over: turn the mic back off instead of leaving it open.
        if (!ok || !clip) {
          if (ok) lens.mic(false);
          stopVoice(lens);
        }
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
      saving = api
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
        .finally(() => {
          saving = null;
          setVoice({ phase: "idle" });
        });
    };
    getLens().then((lens) => {
      if (!lens || cancelled) return;
      lensRef.current = lens;
      setOnGlasses(true);
      finishVoice.current = () => {
        if (clip) stopVoice(lens);
        return saving ?? Promise.resolve();
      };
      off = lens.onAction((action) => {
        const a = actionsRef.current;
        if (action.type === "release") return stopVoice(lens);
        if (action.type === "next") a.next();
        else if (action.type === "back") a.back();
        else if (action.type === "hold") startVoice(lens);
        else if (action.type === "menu" && action.id === MENU.endRun) a.end();
      });
      offAudio = lens.onAudio((pcm) => {
        if (clip && !clip.add(pcm)) stopVoice(lens);
      });
      offWear = lens.onWear((on) => {
        if (on) lens.invalidate();
        setWearing(on);
      });
    });
    return () => {
      cancelled = true;
      // Leaving the run mid-hold must not leave the glasses microphone open.
      if (clip) {
        clip = null;
        lensRef.current?.mic(false);
      }
      finishVoice.current = null;
      off?.();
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

  const saveState = logUrl ? "saved" : saving ? "saving" : "unsaved";
  const view = withVoice(lensView(run, now, saveState), voice, now);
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
    onGlasses,
    logUrl,
    logError,
    needsNotion,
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

/** Vibrates the phone where the browser allows it; silent elsewhere. */
function buzz(pattern: number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Some hosts expose vibrate but refuse it; the lens footer still shows the timer.
  }
}
