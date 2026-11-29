import { canStart, type GuardedStep, guardStep, isBlocking } from "@app/core/guard";
import type { RunStep } from "@app/core/runner";
import {
  clampSamples,
  MAX_SAMPLES,
  mixFactor,
  mixLines,
  mixLineText,
  type StepScale,
  scalableQuantities,
  suggestScale,
} from "@app/core/scale";
import { useState } from "react";
import { Pill } from "../../components/Pill";
import { Button } from "../../components/ui/Button";

type Props = {
  title: string;
  protocol: string;
  initial: GuardedStep[];
  mode: "model" | "offline";
  note?: string;
  /** The guard demo: one number was changed on purpose. */
  demo?: boolean;
  onBack: () => void;
  onStart: (steps: RunStep[], samples: number) => void;
};

const SCALE_LABEL: Record<StepScale, string> = { once: "Once", mix: "Master Mix", each: "Each Tube" };

const chip = {
  ok: "bg-accent-soft text-accent",
  flagged: "bg-sunken text-warn",
  blocked: "bg-sunken text-danger",
} as const;

const label = { ok: "Checked", flagged: "Confirm", blocked: "Blocked" } as const;

// One approval at the desk. Blocked steps are edited here and re-checked on the spot; flagged
// steps need a tick. Nothing on this page can reach the lens until every step passes.
export function ReviewPage({ title, protocol, initial, mode, demo, onBack, onStart }: Props) {
  const [steps, setSteps] = useState(initial);
  /** Steps opened for editing; blocked steps are always open. */
  const [editing, setEditing] = useState<Set<number>>(new Set());
  const [confirmed, setConfirmed] = useState<Set<number>>(new Set());
  const [samples, setSamples] = useState(1);
  const [scales, setScales] = useState<Record<number, StepScale>>(() =>
    Object.fromEntries(initial.map((s) => [s.index, suggestScale(s)])),
  );
  const scaleOf = (step: GuardedStep): StepScale => {
    const chosen = scales[step.index] ?? "once";
    // A step with nothing to multiply cannot be a mix.
    return chosen === "mix" && scalableQuantities(step).length === 0 ? "once" : chosen;
  };

  /** Re-checks a step after the scientist changes its text or the protocol sentence it quotes. */
  function edit(index: number, change: { text?: string; source?: string }) {
    setSteps((all) =>
      all.map((s) =>
        s.index === index
          ? guardStep({ text: change.text ?? s.text, source: change.source ?? s.source }, protocol, index)
          : s,
      ),
    );
    setConfirmed((c) => {
      const copy = new Set(c);
      copy.delete(index);
      return copy;
    });
  }

  function toggle(index: number) {
    setConfirmed((c) => {
      const copy = new Set(c);
      if (copy.has(index)) copy.delete(index);
      else copy.add(index);
      return copy;
    });
  }

  const counts = {
    ok: steps.filter((s) => s.status === "ok").length,
    flagged: steps.filter((s) => s.status === "flagged").length,
    blocked: steps.filter((s) => s.status === "blocked").length,
  };
  const ready = canStart(steps) && steps.every((s) => s.status !== "flagged" || confirmed.has(s.index));

  return (
    <section className="space-y-5">
      <header className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          <Pill>Step 2 of 3 · review</Pill>
          <button type="button" onClick={onBack} className="text-app-body text-ink-3 hover:text-ink">
            ← Edit Protocol
          </button>
        </div>
        <h1 className="mt-3 text-site-h4 font-medium">{title}</h1>
        <p className="text-app-body text-ink-2">
          {steps.length} steps · {counts.ok} checked · {counts.flagged} to confirm · {counts.blocked} blocked
        </p>
        <label className="flex items-center gap-3 pt-2 text-app-body">
          <span>Samples</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_SAMPLES}
            value={samples}
            onChange={(e) => setSamples(clampSamples(Number(e.target.value)))}
            aria-label="Number of samples"
            className="num h-11 w-20 rounded-control border border-line bg-surface px-3"
          />
          <span className="text-app-label text-ink-3">
            {samples > 1
              ? `Master mix made for ${mixFactor(samples)} (${samples} + ${mixFactor(samples) - samples} spare)`
              : "The protocol runs as written"}
          </span>
        </label>
        {mode === "offline" && (
          <p className="text-app-label text-ink-3">Split line by line, with no model.</p>
        )}
        {demo && (
          <p className="mt-2 rounded-control border border-danger/40 bg-sunken p-3 text-app-body text-ink-2">
            This sample has one number changed on purpose, the kind of slip a model makes while rewriting a
            step. The guard blocked it. Fix the step to match its source to start the run.
          </p>
        )}
      </header>

      <ol className="space-y-3">
        {steps.map((step) => (
          <li key={step.index} className="rounded-card border border-line bg-surface p-4 shadow-card">
            <div className="flex items-start justify-between gap-3">
              <span className="num text-app-label text-ink-3">{step.index + 1}</span>
              <span className={`rounded-pill px-2 py-0.5 text-app-label font-medium ${chip[step.status]}`}>
                {label[step.status]}
              </span>
            </div>
            {step.status === "blocked" || editing.has(step.index) ? (
              <input
                aria-label={`Step ${step.index + 1} text`}
                defaultValue={step.text}
                onChange={(e) => edit(step.index, { text: e.target.value })}
                className="mt-2 h-11 w-full rounded-control border border-danger/50 bg-surface px-3 text-app-body"
              />
            ) : (
              <div className="mt-2 flex items-start justify-between gap-3">
                <p className="text-app-body font-medium">{step.text}</p>
                <button
                  type="button"
                  onClick={() => setEditing((e) => new Set(e).add(step.index))}
                  className="shrink-0 text-app-label font-medium text-accent hover:underline"
                >
                  Edit
                </button>
              </div>
            )}
            {step.issues.some((i) => i.code === "source_not_found") ? (
              // The quoted sentence is not in the protocol as written: the scientist copies the real one.
              <label className="mt-2 block text-app-label text-ink-3">
                Protocol sentence for this step, copied from the protocol
                <input
                  aria-label={`Step ${step.index + 1} protocol sentence`}
                  defaultValue={step.source}
                  onChange={(e) => edit(step.index, { source: e.target.value })}
                  className="mt-1 h-11 w-full rounded-control border border-danger/50 bg-surface px-3 text-app-body text-ink"
                />
              </label>
            ) : step.text.trim() === step.source.trim() ? (
              <p className="mt-2 text-app-label text-ink-3">Matches the protocol word for word</p>
            ) : (
              <p className="mt-2 text-app-label text-ink-3">Protocol says: {step.source}</p>
            )}
            {samples > 1 && (
              <div className="mt-3 space-y-2">
                <fieldset className="flex gap-1">
                  <legend className="sr-only">Step {step.index + 1} repeats</legend>
                  {(["once", "mix", "each"] as const)
                    .filter((s) => s !== "mix" || scalableQuantities(step).length > 0)
                    .map((s) => (
                      <label
                        key={s}
                        className={`cursor-pointer rounded-pill px-3 py-1 text-app-label font-medium has-[:focus-visible]:outline-2 ${
                          scaleOf(step) === s ? "bg-ink text-canvas" : "bg-sunken text-ink-2"
                        }`}
                      >
                        <input
                          type="radio"
                          className="sr-only"
                          name={`scale-${step.index}`}
                          checked={scaleOf(step) === s}
                          onChange={() => setScales((all) => ({ ...all, [step.index]: s }))}
                        />
                        {SCALE_LABEL[s]}
                      </label>
                    ))}
                </fieldset>
                {scaleOf(step) === "mix" && (
                  <ul className="num text-app-label text-ink-2">
                    {mixLines(step, "mix", samples).map((l) => (
                      <li key={l.from.start}>
                        {mixLineText(l)}
                        {l.reagent && <span className="text-ink-3"> {l.reagent}</span>}
                      </li>
                    ))}
                  </ul>
                )}
                {scaleOf(step) === "each" && (
                  <p className="text-app-label text-ink-2">
                    Counted tube by tube on the lens, 1 to {samples}.
                  </p>
                )}
              </div>
            )}
            {step.issues.length > 0 && (
              <ul className="mt-2 space-y-1">
                {step.issues.map((issue) => (
                  <li
                    key={`${issue.code}-${issue.raw ?? ""}`}
                    className={`text-app-label ${isBlocking(issue.code) ? "text-danger" : "text-warn"}`}
                  >
                    {issue.message}
                  </li>
                ))}
              </ul>
            )}
            {step.status === "flagged" && (
              <label className="mt-3 flex items-center gap-2 text-app-body">
                <input
                  type="checkbox"
                  checked={confirmed.has(step.index)}
                  onChange={() => toggle(step.index)}
                />
                Value is correct as written
              </label>
            )}
          </li>
        ))}
      </ol>

      <div className="rounded-card border border-line bg-surface p-4">
        <p className="font-mono text-site-tag uppercase text-ink-3">On the glasses</p>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-app-body">
          <dt className="font-medium">Tap</dt>
          <dd className="text-ink-2">Check off a tube, start the timer, or go to the next step</dd>
          <dt className="font-medium">Double Tap</dt>
          <dd className="text-ink-2">Undo the last 5 seconds, or go back a step</dd>
          <dt className="font-medium">Hold</dt>
          <dd className="text-ink-2">Record a voice note on this step</dd>
        </dl>
      </div>

      <div className="sticky bottom-0 -mx-4 border-t border-line bg-canvas/95 px-4 py-3 backdrop-blur">
        <Button
          className="w-full"
          disabled={!ready}
          onClick={() =>
            onStart(
              steps.map((s) => ({ ...s, scale: scaleOf(s) })),
              samples,
            )
          }
        >
          {ready ? "Approve and Start Run" : "Fix blocked steps and confirm flagged ones"}
        </Button>
      </div>
    </section>
  );
}
