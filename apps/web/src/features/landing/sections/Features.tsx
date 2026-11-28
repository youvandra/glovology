import { ArrowRight, ShootingStar, TrendUp } from "@phosphor-icons/react";
import { type ReactElement, useState } from "react";
import { Pill } from "../../../components/Pill";
import { features, GITHUB, SAMPLE_RUN } from "../content";
import { ArrowUpRightIcon, GitHubIcon } from "../icons";
import { BracketLabel, IconLink, SectionTitle } from "../ui";

type Visual = (typeof features.items)[number]["visual"];

function CardTitle({ children }: { children: string }) {
  return (
    <p className="flex items-center gap-2 text-site-body font-semibold whitespace-nowrap text-site-card-ink">
      <span className="grid size-7 place-items-center rounded-control bg-site-card-ink/70 text-site-white">
        <TrendUp size={18} weight="bold" aria-hidden />
      </span>
      {children}
    </p>
  );
}

/** Number guard: what the sample protocol matched, per kind of number. */
function CheckCard() {
  const rows = ["Volumes matched", "Times matched", "Speeds matched", "Counts matched"];
  return (
    <div className="flex w-66 flex-col gap-3">
      <CardTitle>Sample Miniprep Check</CardTitle>
      {rows.map((row) => (
        <div key={row} className="flex flex-col gap-1.5">
          <p className="flex justify-between text-site-small text-site-card-ink-2">
            <span>{row}</span>
            <span>100%</span>
          </p>
          <span className="block h-1.5 rounded-pill bg-site-card-bar" />
        </div>
      ))}
    </div>
  );
}

/** Hands-free run: the sample run's timers, one bar per timed step. */
function TimersCard() {
  const bars = [
    { step: "S1", h: "h-10" },
    { step: "S4", h: "h-6" },
    { step: "S6", h: "h-16" },
    { step: "S8", h: "h-8" },
    { step: "S10", h: "h-12" },
  ];
  return (
    <div className="flex w-66 flex-col gap-3">
      <CardTitle>Timers</CardTitle>
      <p className="text-center text-site-card-ink-2">
        <span className="font-semibold text-site-h3 text-site-card-ink">8</span> in the sample run
      </p>
      <p className="flex items-center gap-2 rounded-control bg-site-white/60 px-2 py-1.5 text-site-body text-site-ok">
        <TrendUp size={16} weight="bold" aria-hidden /> Telegram warns 1 min before
      </p>
      <div className="flex items-end justify-between px-3 pt-2">
        {bars.map((b) => (
          <span key={b.step} className="flex flex-col items-center gap-1.5">
            <span className={`block w-5 rounded-t-control bg-site-card-ink/40 ${b.h}`} />
            <span className="text-site-tag text-site-card-ink-2">{b.step}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Timers and alerts: a running timer as the lens shows it. */
function TimerCard() {
  return (
    <div className="flex w-70 flex-col gap-2">
      <div className="flex items-center gap-3 rounded-control bg-site-white/60 p-2">
        <img
          loading="lazy"
          src="./screens/lens-timer.png"
          alt=""
          className="size-11 rounded-control bg-site-black object-cover"
        />
        <div>
          <p className="text-site-body font-semibold text-site-card-ink">Centrifuge 10 min</p>
          <p className="font-mono text-site-tag text-site-card-ink-2">Step 6</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {[
          ["Status", "Running"],
          ["Alert", "1 min before"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-control bg-site-white/60 p-2">
            <p className="font-mono text-site-tag uppercase text-site-card-ink-2">{k}</p>
            <p className="text-site-small font-semibold text-site-card-ink-2">{v}</p>
          </div>
        ))}
      </div>
      <div className="relative overflow-hidden rounded-control bg-site-black">
        <img
          loading="lazy"
          src="./screens/lens-timer.png"
          alt="The lens with a running timer"
          className="w-full"
        />
      </div>
    </div>
  );
}

/** Run record: where the record goes. */
function RecordCard() {
  const tiles: (string | null)[] = [null, "notion", null, "github", null, "telegram", null, "even", null];
  const logos: Record<string, { src: string; alt: string }> = {
    notion: { src: "./landing/logo-notion.png", alt: "Notion" },
    telegram: { src: "./landing/logo-telegram.png", alt: "Telegram" },
    even: { src: "./landing/logo-even.png", alt: "Even Realities" },
  };
  return (
    <div className="flex w-72 flex-col gap-3 tab:w-90">
      <p className="flex items-center gap-1.5">
        {[0, 1, 2].map((d) => (
          <span key={d} className="size-2 rounded-pill bg-site-card-ink-2" />
        ))}
        <span className="flex-1 text-center font-mono text-site-tag text-site-card-ink-2">glovology</span>
      </p>
      <div className="grid grid-cols-3 gap-3 rounded-card bg-site-card-ink/10 p-3">
        {tiles.map((t, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed grid of nine tiles
            key={i}
            className={`grid h-16 place-items-center rounded-control ${t ? "bg-site-white" : "bg-site-card-ink/40"}`}
          >
            {t === "github" && <GitHubIcon className="size-10 text-site-black" weight={2} />}
            {t && t !== "github" && (
              <img
                loading="lazy"
                src={logos[t]?.src}
                alt={logos[t]?.alt}
                className="max-h-6 max-w-16 object-contain"
              />
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

const VISUALS: Record<Visual, () => ReactElement> = {
  check: CheckCard,
  timers: TimersCard,
  timer: TimerCard,
  record: RecordCard,
};

export function Features() {
  const [active, setActive] = useState(0);
  const item = features.items[active] ?? features.items[0];
  const Card = VISUALS[item.visual];

  return (
    <section id="features" className="w-full max-w-site scroll-mt-24 border border-site-line bg-site-bg">
      <div className="flex">
        <div className="hidden w-20 shrink-0 bg-site-panel desk:block" />
        <div className="flex flex-1 flex-col items-center gap-2 border-x border-site-line px-4 pt-10 pb-9 text-center desk:pt-8">
          <BracketLabel icon={ShootingStar}>{features.eyebrow}</BracketLabel>
          <SectionTitle className="max-w-126">{features.title}</SectionTitle>
        </div>
        <div className="hidden w-20 shrink-0 bg-site-panel desk:block" />
      </div>

      <div
        role="tablist"
        aria-label="Features"
        className="flex overflow-x-auto border-y border-site-line bg-site-panel desk:px-20"
      >
        {features.items.map((f, i) => (
          <button
            key={f.tab}
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-controls="feature-panel"
            onClick={() => setActive(i)}
            className={`min-w-40 flex-1 border-r border-site-line px-3 pt-2.5 pb-5 text-left text-site-body transition-colors duration-300 first:border-l ${i === active ? "bg-site-active text-site-ink" : "text-site-ink-2 hover:text-site-ink"}`}
          >
            {f.tab}
          </button>
        ))}
      </div>

      <div id="feature-panel" role="tabpanel" className="mt-4 flex flex-col bg-site-panel desk:flex-row">
        <div className="flex flex-col justify-between gap-10 p-4 tab:p-9 desk:w-162">
          <div className="flex flex-col items-start gap-3">
            <Pill>{item.tab}</Pill>
            <h3 className="text-site-h4 text-site-ink tab:text-site-h3">{item.title}</h3>
          </div>
          <ul className="flex flex-col gap-2">
            {item.points.map((p) => (
              <li key={p} className="flex items-stretch border border-site-line">
                <span className="grid w-10 shrink-0 place-items-center border-r border-site-line bg-site-chip text-site-ink-2">
                  <ArrowRight size={18} weight="light" aria-hidden />
                </span>
                <span className="px-3 py-2 text-site-small text-site-ink-2">{p}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex flex-1 flex-col">
          <div className="relative grid h-90 place-items-center overflow-hidden desk:h-full desk:min-h-90">
            <img loading="lazy" src={item.bg} alt="" className="absolute inset-0 size-full object-cover" />
            <div className="absolute top-2 right-2">
              <IconLink href={item.visual === "record" ? GITHUB : SAMPLE_RUN} label="Try it">
                <ArrowUpRightIcon className="size-8" />
              </IconLink>
            </div>
            <div className="site-card-shadow relative rounded-card bg-site-card/95 p-5">
              <Card />
            </div>
          </div>
          <div className="border-2 border-site-line bg-site-panel p-4">
            <p className="flex items-center gap-2 font-mono text-site-tag uppercase text-site-ink-2">
              <span className="size-2 rotate-45 bg-site-ink-2 opacity-60" />
              {item.chipsTitle}
            </p>
            <ul className="mt-3 flex flex-wrap gap-3">
              {item.chips.map((c) => (
                <li
                  key={c}
                  className="rounded-control border border-site-line bg-site-chip px-3 py-2 font-mono text-site-tag text-site-ink-2"
                >
                  {c}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
