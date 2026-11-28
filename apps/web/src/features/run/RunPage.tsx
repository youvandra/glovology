import { notesForVisit, runRecordText } from "@app/core/record";
import { activeTimers, formatClock, itemsLeft, type Run, type RunStep } from "@app/core/runner";
import { useState } from "react";
import { LensPreview } from "../../components/LensPreview";
import { Button } from "../../components/ui/Button";
import { runStore } from "./store";
import { useRun } from "./useRun";

/** Who took each timer from Telegram, as the phone learned it, for the copied record. */
function takesOf(run: Run) {
  return run.timers.flatMap((t) =>
    t.takenBy ? [{ stepIndex: t.stepIndex, label: t.label, name: t.takenBy.name, at: t.takenBy.at }] : [],
  );
}

type Props = { title: string; steps: RunStep[]; samples: number; resume?: Run; onDone: () => void };

// The phone during a run: a mirror of the lens, the same controls as the ring, and the record
// as it is written. Gloved hands use the ring; this page is for whoever is beside the bench.
export function RunPage({ title, steps, samples, resume, onDone }: Props) {
  const {
    run,
    now,
    view,
    headDown,
    onGlasses,
    outbox,
    heldCount,
    logUrl,
    logError,
    saving,
    retrySave,
    actions,
    voiceError,
  } = useRun(title, steps, samples, resume);
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState(false);
  const copyRecord = () => {
    navigator.clipboard
      .writeText(runRecordText({ ...run, takes: takesOf(run) }))
      .then(() => setCopied(true))
      .catch(() => setCopied(false));
  };
  const newRun = () => {
    // The scientist chose to move on: the stored record goes, saved or copied or not.
    runStore.clear().finally(onDone);
  };
  const ended = run.endedAt !== null;

  return (
    <section className="space-y-5">
      <LensPreview view={view} live={onGlasses} />
      {headDown && (
        <p className="text-app-label text-ink-3">
          Lens hidden while you look down. Tap the ring to bring it back.
        </p>
      )}
      {voiceError && <p className="text-app-label text-ink-3">Voice note kept as a flag: {voiceError}</p>}
      {resume && run.id === resume.id && (
        <p className="text-app-label text-ink-3">Picked up where the run was left.</p>
      )}

      {!ended && (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="quiet" onClick={actions.back}>
            Back
          </Button>
          <Button onClick={actions.next}>{itemsLeft(run) > 0 ? "Check Off" : "Next Step"}</Button>
          <Button
            variant="quiet"
            onClick={actions.startTimers}
            disabled={!run.steps[run.current]?.timers.length}
          >
            Start Timer
          </Button>
          <Button variant="quiet" onClick={actions.showSource}>
            Show Source
          </Button>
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
                  {t.takenBy && <span className="text-ink-3"> · {t.takenBy.name} has it</span>}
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
                    {t.takenBy && <> · {t.takenBy.name} has it</>}
                  </span>
                  <span>Done</span>
                </li>
              ))}
          </ul>
        )}
        {heldCount > 0 && (
          <p className="mt-3 text-app-label text-ink-3">
            Telegram alerts come from the server, so they arrive with this phone locked. A teammate can press
            I've Got It to take a timer.
          </p>
        )}
        {outbox.length > 0 && (
          <p className="mt-3 text-app-label text-ink-3">
            Telegram: {outbox.filter((o) => o.ok).length} sent
            {outbox.some((o) => !o.ok) ? `, ${outbox.filter((o) => !o.ok).length} failed` : ""}
            {outbox.findLast((o) => !o.ok)?.error ? ` (${outbox.findLast((o) => !o.ok)?.error})` : ""}
          </p>
        )}
      </div>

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

      {ended ? (
        <div className="space-y-2">
          {logUrl && (
            <a
              href={logUrl}
              target="_blank"
              rel="noreferrer"
              className="block text-app-body text-accent underline"
            >
              Open the run log in Notion
            </a>
          )}
          {saving && <p className="text-app-body text-ink-3">Saving the run log…</p>}
          {logError && !saving && (
            <>
              <p className="text-app-body text-danger">Run log not saved: {logError}</p>
              <p className="text-app-label text-ink-3">
                The record stays on this phone until it is saved, or until New Run.
              </p>
            </>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="quiet" onClick={retrySave} disabled={saving || logUrl !== null}>
              Retry Save
            </Button>
            <Button variant="quiet" onClick={copyRecord}>
              {copied ? "Copied" : "Copy Record"}
            </Button>
          </div>
          <Button variant="quiet" className="w-full" onClick={newRun}>
            New Run
          </Button>
        </div>
      ) : (
        <Button variant="danger" className="w-full" onClick={actions.end}>
          End Run
        </Button>
      )}
    </section>
  );
}
