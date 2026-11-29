import { notesForVisit, runRecordText } from "@app/core/record";
import { activeTimers, formatClock, itemsLeft, type Run, type RunStep, timerDue } from "@app/core/runner";
import { useEffect, useState } from "react";
import { LensPreview } from "../../components/LensPreview";
import { Button } from "../../components/ui/Button";
import { NotionConnect } from "../setup/NotionConnect";
import { runStore } from "./store";
import { useRun } from "./useRun";

type Props = { title: string; steps: RunStep[]; samples: number; resume?: Run; onDone: () => void };

// The phone during a run: a mirror of the lens, the same controls as the ring, and the record
// as it is written. Gloved hands use the ring; this page is for whoever is beside the bench.
export function RunPage({ title, steps, samples, resume, onDone }: Props) {
  const { run, now, view, onGlasses, logUrl, logError, needsNotion, saving, retrySave, actions, voiceError } =
    useRun(title, steps, samples, resume);
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState(false);
  const copyRecord = () => {
    navigator.clipboard
      .writeText(runRecordText(run))
      .then(() => setCopied(true))
      .catch(() => setCopied(false));
  };
  const newRun = () => {
    // The scientist chose to move on: the stored record goes, saved or copied or not.
    runStore.clear().finally(onDone);
  };
  const ended = run.endedAt !== null;
  // End Run asks twice: the first press arms it for 3 seconds.
  const [arming, setArming] = useState(false);
  useEffect(() => {
    if (!arming) return;
    const t = setTimeout(() => setArming(false), 3000);
    return () => clearTimeout(t);
  }, [arming]);

  return (
    <section className="space-y-5">
      <LensPreview view={view} live={onGlasses} />
      {voiceError && <p className="text-app-label text-ink-3">Voice note kept as a flag: {voiceError}</p>}
      {resume && run.id === resume.id && (
        <p className="text-app-label text-ink-3">Picked up where the run was left.</p>
      )}

      {!ended && (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="quiet" onClick={actions.back}>
            Back
          </Button>
          <Button onClick={actions.next}>{nextLabel(run)}</Button>
        </div>
      )}

      {!ended && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            actions.note(draft);
            setDraft("");
          }}
        >
          <input
            aria-label="Deviation note"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Note on this step, e.g. incubated 7 min"
            className="h-11 min-w-0 flex-1 rounded-control border border-line bg-surface px-3 text-app-body"
          />
          <Button type="submit" variant="quiet" disabled={draft.trim() === ""}>
            Add Note
          </Button>
        </form>
      )}

      {ended && (
        <EndCard {...{ logUrl, logError, needsNotion, saving, retrySave, copyRecord, copied, newRun }} />
      )}

      {!ended && (
        <div className="rounded-card border border-line bg-surface p-4">
          <h2 className="font-mono text-site-tag uppercase text-ink-3">Timers</h2>
          {run.timers.length === 0 ? (
            <p className="mt-2 text-app-body text-ink-3">No timer running.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-app-body">
              {activeTimers(run).map((t) => (
                <li key={t.id} className="flex justify-between">
                  <span>
                    Step {t.stepIndex + 1}: {t.label}
                  </span>
                  <span className="num font-medium">{formatClock(t.endsAt - now)}</span>
                </li>
              ))}
              {run.timers
                .filter((t) => t.done)
                .map((t) => (
                  <li key={t.id} className="flex justify-between text-ink-3">
                    <span>
                      Step {t.stepIndex + 1}: {t.label}
                    </span>
                    <span>Done</span>
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}

      <div className="rounded-card border border-line bg-surface p-4">
        <h2 className="font-mono text-site-tag uppercase text-ink-3">Record</h2>
        <ol className="mt-2 space-y-2 text-app-body">
          {run.visits.map((v) => (
            <li key={`${v.stepIndex}-${v.enteredAt}`}>
              <span className="num text-ink-3">{new Date(v.enteredAt).toLocaleTimeString()}</span> Step{" "}
              {v.stepIndex + 1}
              {v.leftAt !== null && (
                <span className="text-ink-3"> · {formatClock(v.leftAt - v.enteredAt)}</span>
              )}
              {notesForVisit(run, v).map((n) => (
                <p key={n.id} className="ml-4 text-ink-2">
                  Note: {n.text}
                </p>
              ))}
            </li>
          ))}
        </ol>
      </div>

      {!ended && (
        <Button
          variant="danger"
          className="w-full"
          onClick={() => {
            if (!arming) return setArming(true);
            setArming(false);
            actions.end();
          }}
        >
          {arming ? "Tap Again to End" : "End Run"}
        </Button>
      )}
    </section>
  );
}

/** The phone's one forward button says what the ring tap would do now. */
function nextLabel(run: Run): string {
  if (itemsLeft(run) > 0) return "Check Off";
  if (timerDue(run)) return `Start ${run.steps[run.current]?.timers.map((t) => t.label).join(" + ")}`;
  return "Next Step";
}

type EndProps = {
  logUrl: string | null;
  logError: string | null;
  needsNotion: boolean;
  saving: boolean;
  retrySave: () => void;
  copyRecord: () => void;
  copied: boolean;
  newRun: () => void;
};

/** After End Run: one next step, chosen by where the run log stands. */
function EndCard({ logUrl, logError, needsNotion, saving, retrySave, copyRecord, copied, newRun }: EndProps) {
  const primary =
    "inline-flex h-11 w-full items-center justify-center rounded-control border border-site-stroke bg-site-ink px-4 text-site-small font-semibold text-site-bg hover:bg-site-white";
  return (
    <div className="space-y-3 rounded-card border border-line bg-surface p-4">
      <h2 className="text-site-h4 font-medium">Run complete</h2>
      {logUrl && (
        <>
          <p className="text-app-body text-ink-2">The run log is in Notion, one row per step.</p>
          <a href={logUrl} target="_blank" rel="noreferrer" className={primary}>
            Open Run Log in Notion
          </a>
        </>
      )}
      {saving && <p className="text-app-body text-ink-2">Saving the run log to Notion…</p>}
      {needsNotion && !logUrl && !saving && (
        <>
          <p className="text-app-body text-ink-2">
            Save this run to Notion. Connect it and the log saves itself, one row per step.
          </p>
          <NotionConnect onConnected={retrySave} />
        </>
      )}
      {logError && !saving && !logUrl && (
        <>
          <p className="text-app-body text-danger">The run log was not saved. {logError}</p>
          <Button className="w-full" onClick={retrySave}>
            Retry Save
          </Button>
        </>
      )}
      <p className="text-app-label text-ink-3">
        The record stays on this phone until it is saved, or until New Run.
      </p>
      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={copyRecord}
          className="text-app-body font-medium text-accent hover:underline"
        >
          {copied ? "Copied" : "Copy Record"}
        </button>
        <Button variant="quiet" onClick={newRun}>
          New Run
        </Button>
      </div>
    </div>
  );
}
