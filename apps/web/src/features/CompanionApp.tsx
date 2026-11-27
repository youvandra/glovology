import { product } from "@app/config/constants";
import type { GuardedStep } from "@app/core/guard";
import { useState } from "react";
import type { ParseResult } from "../lib/api";
import { ReviewPage } from "./review/ReviewPage";
import { RunPage } from "./run/RunPage";
import { SetupPage } from "./setup/SetupPage";

type Phase =
  | { name: "setup" }
  | { name: "review"; title: string; protocol: string; result: ParseResult }
  | { name: "run"; title: string; steps: GuardedStep[] };

// The page the Even app opens on the phone. Setup and review happen here at the desk; during the
// run the glasses carry the work and this page mirrors them.
export function CompanionApp() {
  const [phase, setPhase] = useState<Phase>({ name: "setup" });

  return (
    <main className="mx-auto min-h-dvh w-full max-w-xl px-4 pb-10">
      <header className="flex h-14 items-center justify-between">
        <span className="font-semibold tracking-tight">{product.name}</span>
        <span className="text-app-label text-ink-3">
          {phase.name === "setup" ? "Setup" : phase.name === "review" ? "Review" : "Run"}
        </span>
      </header>

      {phase.name === "setup" && (
        <SetupPage
          onParsed={(title, protocol, result) => setPhase({ name: "review", title, protocol, result })}
        />
      )}
      {phase.name === "review" && (
        <ReviewPage
          title={phase.title}
          protocol={phase.protocol}
          initial={phase.result.steps}
          mode={phase.result.mode}
          note={phase.result.note}
          onBack={() => setPhase({ name: "setup" })}
          onStart={(steps) => setPhase({ name: "run", title: phase.title, steps })}
        />
      )}
      {phase.name === "run" && (
        <RunPage title={phase.title} steps={phase.steps} onDone={() => setPhase({ name: "setup" })} />
      )}
    </main>
  );
}
