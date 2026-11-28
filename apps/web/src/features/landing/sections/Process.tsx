import { FlowArrow, ListChecks, Microscope, Scan, SelectionBackground } from "@phosphor-icons/react";
import { useState } from "react";
import { Pill } from "../../../components/Pill";
import { process } from "../content";
import { BracketLabel, SectionTitle } from "../ui";

const ICONS = {
  scan: Scan,
  selection: SelectionBackground,
  microscope: Microscope,
  checks: ListChecks,
} as const;

/** How long each step stays before the next one (the Framer progressive tab). */
const STEP_MS = 6000;

export function Process() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  // Steps advance on their own (the bar's animation end moves on) until the visitor picks one;
  // hovering holds the bar. Reduced motion starts with the steps held.
  const [auto, setAuto] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const nextStep = () => setActive((a) => (a + 1) % process.steps.length);

  const step = process.steps[active] ?? process.steps[0];
  const Icon = ICONS[step.icon];

  return (
    <section id="how-it-works" className="flex w-full flex-col items-center gap-11 scroll-mt-24">
      <div className="flex flex-col items-center gap-3 px-4 text-center">
        <BracketLabel icon={FlowArrow}>{process.eyebrow}</BracketLabel>
        <SectionTitle className="max-w-196">{process.title}</SectionTitle>
        <p className="max-w-172 text-site-body text-site-ink-2">{process.body}</p>
      </div>

      {/* biome-ignore lint/a11y/noStaticElementInteractions: hover only holds the auto-advance; tabs stay keyboard-driven */}
      <div
        className="flex w-full max-w-site flex-col gap-5 border border-site-line bg-site-bg"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <div
          role="tablist"
          aria-label="Steps"
          className="flex overflow-x-auto border border-site-line bg-site-panel"
        >
          {process.steps.map((s, i) => {
            const on = i === active;
            return (
              <button
                key={s.tab}
                type="button"
                role="tab"
                aria-selected={on}
                aria-controls="process-panel"
                onClick={() => {
                  setActive(i);
                  setAuto(false);
                }}
                className="flex min-w-36 flex-1 flex-col text-left"
              >
                <span
                  className={`flex items-center gap-2 px-3 py-2 transition-colors duration-300 ${on ? "bg-site-active text-site-ink" : "text-site-ink-2"}`}
                >
                  <span className="grid size-8 place-items-center border border-site-stroke font-mono text-site-small">
                    {i + 1}
                  </span>
                  <span className="font-mono text-site-small uppercase">{s.tab}</span>
                </span>
                <span className="block h-4 border-x border-b border-site-line bg-site-panel p-1">
                  {on &&
                    (auto ? (
                      <span
                        key={active}
                        className={`site-progress block h-2 bg-site-active ${paused ? "site-progress-held" : ""}`}
                        style={{ animationDuration: `${STEP_MS}ms` }}
                        onAnimationEnd={nextStep}
                      />
                    ) : (
                      <span className="block h-2 w-full bg-site-active" />
                    ))}
                </span>
              </button>
            );
          })}
        </div>

        <div
          id="process-panel"
          role="tabpanel"
          className="flex flex-col bg-site-panel desk:flex-row desk:gap-13"
        >
          <div className="flex flex-1 flex-col justify-between gap-12 border border-site-line p-3 tab:p-9 tab:pr-14 desk:gap-32">
            <div className="flex flex-col items-start gap-3">
              <Pill>Step {active + 1}</Pill>
              <h3 className="text-site-h4 text-site-ink tab:text-site-h3">{step.title}</h3>
              <p className="text-site-small text-site-ink-2">{step.body}</p>
            </div>
            <span className="self-start rounded-control border border-site-line bg-site-chip px-3 py-2.5 font-mono text-site-small uppercase text-site-ink-2">
              {step.chip}
            </span>
          </div>
          <div className="hidden w-8 desk:block" />
          <div className="flex flex-1 flex-col desk:h-101">
            <div className="h-10 border-x border-site-line desk:flex-1" />
            <div className="group relative mx-auto h-65 w-11/12 overflow-hidden tab:h-71 desk:w-116">
              <img
                loading="lazy"
                src={step.image}
                alt=""
                className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-out group-hover:scale-130"
              />
              <span className="site-icon-tile absolute top-1/2 left-1/2 grid size-20 -translate-1/2 place-items-center rounded-card bg-site-icon-fill text-site-ink backdrop-blur-sm">
                <Icon size={48} weight="regular" aria-hidden />
              </span>
            </div>
            <div className="h-10 border-x border-site-line desk:flex-1" />
          </div>
          <div className="hidden w-8 desk:block" />
        </div>
      </div>
    </section>
  );
}
