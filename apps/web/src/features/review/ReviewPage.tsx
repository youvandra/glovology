import { canStart, type GuardedStep, guardStep } from "@app/core/guard";
import { useState } from "react";
import { Button } from "../../components/ui/Button";

type Props = {
  title: string;
  protocol: string;
  initial: GuardedStep[];
  mode: "model" | "offline";
  note?: string;
  onBack: () => void;
  onStart: (steps: GuardedStep[]) => void;
};

const chip = {
  ok: "bg-accent-soft text-accent",
  flagged: "bg-sunken text-warn",
  blocked: "bg-sunken text-danger",
} as const;

const label = { ok: "Checked", flagged: "Confirm", blocked: "Blocked" } as const;

// One approval at the desk. Blocked steps are edited here and re-checked on the spot; flagged
// steps need a tick. Nothing on this page can reach the lens until every step passes.
export function ReviewPage({ title, protocol, initial, mode, note, onBack, onStart }: Props) {
  const [steps, setSteps] = useState(initial);
  const [confirmed, setConfirmed] = useState<Set<number>>(new Set());

  function edit(index: number, text: string) {
    setSteps((all) =>
      all.map((s) => (s.index === index ? guardStep({ text, source: s.source }, protocol, index) : s)),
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
        <button type="button" onClick={onBack} className="text-app-body text-ink-3 hover:text-ink">
          ← Edit Protocol
        </button>
        <h1 className="text-app-title font-semibold">{title}</h1>
        <p className="text-app-body text-ink-2">
          {steps.length} steps · {counts.ok} checked · {counts.flagged} to confirm · {counts.blocked} blocked
        </p>
        {mode === "offline" && (
          <p className="text-app-label text-ink-3">
            Split line by line without a model{note ? `: ${note}` : "."}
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
            {step.status === "blocked" ? (
              <input
                aria-label={`Step ${step.index + 1} text`}
                defaultValue={step.text}
                onChange={(e) => edit(step.index, e.target.value)}
                className="mt-2 h-11 w-full rounded-control border border-danger/50 bg-surface px-3 text-app-body"
              />
            ) : (
              <p className="mt-2 text-app-body font-medium">{step.text}</p>
            )}
            <p className="mt-2 text-app-label text-ink-3">Source: {step.source}</p>
            {step.issues.length > 0 && (
              <ul className="mt-2 space-y-1">
                {step.issues.map((issue) => (
                  <li
                    key={`${issue.code}-${issue.raw ?? ""}`}
                    className={`text-app-label ${issue.code === "dropped_quantity" || issue.code === "out_of_range" ? "text-warn" : "text-danger"}`}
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
                I checked this against the protocol
              </label>
            )}
          </li>
        ))}
      </ol>

      <div className="sticky bottom-0 -mx-4 border-t border-line bg-canvas/95 px-4 py-3 backdrop-blur">
        <Button className="w-full" disabled={!ready} onClick={() => onStart(steps)}>
          {ready ? "Approve and Start Run" : "Fix blocked steps and confirm flagged ones"}
        </Button>
      </div>
    </section>
  );
}
