import type { Run, RunStep } from "@app/core/runner";
import { suggestScale } from "@app/core/scale";
import { useEffect, useRef, useState } from "react";
import { LensPreview } from "../components/LensPreview";
import { Wordmark } from "../components/Wordmark";
import { getLens } from "../glasses/lens";
import { idleView } from "../glasses/view";
import { api, type ParseResult } from "../lib/api";
import { resetScroll } from "../lib/motion";
import { ReviewPage } from "./review/ReviewPage";
import { RunPage } from "./run/RunPage";
import { runStore } from "./run/store";
import { SetupPage } from "./setup/SetupPage";
import { plantSlip, SAMPLE_PROTOCOL, sampleRequest } from "./setup/sample";

type Phase =
  | { name: "setup" }
  | { name: "review"; title: string; protocol: string; result: ParseResult; demo?: boolean }
  | { name: "run"; title: string; steps: RunStep[]; samples: number; resume?: Run };

// The page the Even app opens on the phone. Setup and review happen here at the desk; during the
// run the glasses carry the work and this page mirrors them.
export function CompanionApp() {
  const [phase, setPhase] = useState<Phase>({ name: "setup" });
  const sampleAsked = useRef(false);

  // Each phase opens at its top.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on the phase change itself
  useEffect(() => {
    resetScroll();
  }, [phase.name]);

  /** The guard demo: the sample with one planted slip, opened in review. */
  function openGuardDemo() {
    const { title, text } = SAMPLE_PROTOCOL;
    api
      .parse(text)
      .then((result) => {
        const steps = plantSlip(result.steps, text);
        setPhase({ name: "review", title, protocol: text, result: { ...result, steps }, demo: true });
      })
      .catch(() => undefined);
  }

  // Before the run the lens says what is happening on the phone; during the run useRun owns it.
  const idleTitle = phase.name === "review" ? phase.title : undefined;
  const [onGlasses, setOnGlasses] = useState(false);
  useEffect(() => {
    if (phase.name === "run") return;
    getLens().then((lens) => {
      setOnGlasses(Boolean(lens));
      lens?.draw(idleView(phase.name, idleTitle)).catch(() => undefined);
    });
  }, [phase.name, idleTitle]);

  // An unfinished run comes back first. Otherwise `?sample` opens the sample protocol and
  // `?sample=run` also starts a clean run.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once at startup by design
  useEffect(() => {
    if (sampleAsked.current) return;
    sampleAsked.current = true;
    function openSample() {
      const request = sampleRequest(window.location.search);
      if (!request) return;
      if (request.open === "guard") return openGuardDemo();
      const { title, text } = request.protocol;
      api
        .parse(text)
        .then((result) => {
          const clean = result.steps.every((s) => s.status === "ok");
          const steps = result.steps.map((s) => ({ ...s, scale: suggestScale(s) }));
          if (request.open === "run" && clean)
            setPhase({ name: "run", title, steps, samples: request.samples });
          else setPhase({ name: "review", title, protocol: text, result });
        })
        .catch(() => undefined);
    }
    runStore.load().then((saved) => {
      // A finished run stays on screen after a reload, unless a sample was asked for.
      const finished = saved?.endedAt != null;
      if (saved && !(finished && sampleRequest(window.location.search))) {
        setPhase({
          name: "run",
          title: saved.protocolTitle,
          steps: [...saved.steps],
          samples: saved.samples,
          resume: saved,
        });
        return;
      }
      openSample();
    });
  }, []);

  const steps = ["Setup", "Review", "Run"] as const;
  const current = phase.name === "setup" ? 0 : phase.name === "review" ? 1 : 2;

  return (
    <div className="app min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-line bg-canvas">
        <div className="mx-auto flex h-16 w-full max-w-xl items-center justify-between gap-4 px-4">
          <a href="#/about" aria-label="About Glovology">
            <Wordmark />
          </a>
          <ol className="flex" aria-label="Where you are">
            {steps.map((label, i) => (
              <li
                key={label}
                aria-current={i === current ? "step" : undefined}
                className={`-ml-px border border-line px-2.5 py-1.5 font-mono text-site-tag uppercase ${
                  i === current ? "bg-surface text-site-eyebrow" : "text-ink-3"
                }`}
              >
                {label}
              </li>
            ))}
          </ol>
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl space-y-8 px-4 pt-6 pb-10">
        {/* Setup shows the lens only when glasses are on; it would only say "waiting" otherwise. */}
        {(phase.name === "review" || (phase.name === "setup" && onGlasses)) && (
          <LensPreview view={idleView(phase.name, idleTitle)} live={onGlasses} />
        )}
        {phase.name === "setup" && (
          <SetupPage
            onParsed={(title, protocol, result) => setPhase({ name: "review", title, protocol, result })}
            onSample={openGuardDemo}
          />
        )}
        {phase.name === "review" && (
          <ReviewPage
            title={phase.title}
            protocol={phase.protocol}
            initial={phase.result.steps}
            mode={phase.result.mode}
            note={phase.result.note}
            demo={phase.demo}
            onBack={() => setPhase({ name: "setup" })}
            onStart={(steps, samples) => setPhase({ name: "run", title: phase.title, steps, samples })}
          />
        )}
        {phase.name === "run" && (
          <RunPage
            title={phase.title}
            steps={phase.steps}
            samples={phase.samples}
            resume={phase.resume}
            onDone={() => setPhase({ name: "setup" })}
          />
        )}
      </main>
    </div>
  );
}
