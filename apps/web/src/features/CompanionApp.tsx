import { product } from "@app/config/constants";
import type { GuardedStep } from "@app/core/guard";
import type { Run } from "@app/core/runner";
import { useEffect, useRef, useState } from "react";
import { getLens } from "../glasses/lens";
import { idleView } from "../glasses/view";
import { api, type ParseResult } from "../lib/api";
import { ReviewPage } from "./review/ReviewPage";
import { RunPage } from "./run/RunPage";
import { runStore } from "./run/store";
import { SetupPage } from "./setup/SetupPage";
import { SAMPLE_PROTOCOL, sampleRequest } from "./setup/sample";

type Phase =
  | { name: "setup" }
  | { name: "review"; title: string; protocol: string; result: ParseResult }
  | { name: "run"; title: string; steps: GuardedStep[]; resume?: Run };

// The page the Even app opens on the phone. Setup and review happen here at the desk; during the
// run the glasses carry the work and this page mirrors them.
export function CompanionApp() {
  const [phase, setPhase] = useState<Phase>({ name: "setup" });
  const sampleAsked = useRef(false);

  // Before the run the lens says what is happening on the phone; during the run useRun owns it.
  const idleTitle = phase.name === "review" ? phase.title : undefined;
  useEffect(() => {
    if (phase.name === "run") return;
    getLens().then((lens) => lens?.draw(idleView(phase.name, idleTitle)).catch(() => undefined));
  }, [phase.name, idleTitle]);

  // An unfinished run comes back first. Otherwise `?sample` opens the sample protocol and
  // `?sample=run` also starts a clean run.
  useEffect(() => {
    if (sampleAsked.current) return;
    sampleAsked.current = true;
    function openSample() {
      const request = sampleRequest(window.location.search);
      if (!request) return;
      const { title, text } = SAMPLE_PROTOCOL;
      api
        .parse(text)
        .then((result) => {
          const clean = result.steps.every((s) => s.status === "ok");
          if (request === "run" && clean) setPhase({ name: "run", title, steps: result.steps });
          else setPhase({ name: "review", title, protocol: text, result });
        })
        .catch(() => undefined);
    }
    runStore.load().then((saved) => {
      if (saved) {
        setPhase({ name: "run", title: saved.protocolTitle, steps: [...saved.steps], resume: saved });
        return;
      }
      openSample();
    });
  }, []);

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
        <RunPage
          title={phase.title}
          steps={phase.steps}
          resume={phase.resume}
          onDone={() => setPhase({ name: "setup" })}
        />
      )}
    </main>
  );
}
