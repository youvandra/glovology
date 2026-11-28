import { Target } from "@phosphor-icons/react";
import type { ComponentType, SVGProps } from "react";
import { Pill } from "../../../components/Pill";
import { GITHUB, hero, SAMPLE_RUN, worksWith } from "../content";
import {
  ArticleIcon,
  BarsIcon,
  MicroscopeIcon,
  ScanIcon,
  TargetIcon,
  ThermometerIcon,
  WavesIcon,
} from "../icons";
import { BracketLabel, SiteButton } from "../ui";

const NOTE_ICONS: Record<string, ComponentType<SVGProps<SVGSVGElement> & { weight?: number }>> = {
  scan: ScanIcon,
  microscope: MicroscopeIcon,
  target: TargetIcon,
  waves: WavesIcon,
  bars: BarsIcon,
  thermometer: ThermometerIcon,
};

/** The glass "notification/success metric box" from the Framer hero. */
function Notification({ icon, title, meta }: { icon: string; title: string; meta: string }) {
  const Icon = NOTE_ICONS[icon] ?? ScanIcon;
  return (
    <div className="flex w-11/12 items-center gap-1 rounded-card border border-site-button bg-site-glass p-1 backdrop-blur-md tab:gap-2 tab:p-2">
      <div className="site-glass grid place-items-center overflow-hidden rounded-control border-2 border-site-button p-3 text-site-glass-ink">
        <Icon className="size-6 tab:size-8" weight={2} />
      </div>
      <div className="site-glass flex h-12 min-w-0 flex-1 flex-col justify-center gap-1 overflow-hidden rounded-control border-2 border-site-button px-2.5 tab:h-14 tab:px-6">
        <p className="truncate font-mono text-site-tag font-medium text-site-glass-ink tab:text-site-body">
          {title}
        </p>
        <p className="text-site-tag font-medium text-site-glass-ink opacity-70">{meta}</p>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section id="top" className="w-full max-w-site">
      <div className="flex flex-col bg-site-panel desk:flex-row">
        <div className="flex flex-col justify-center gap-10 px-4 pt-8 pb-9 tab:px-9 desk:w-site-text desk:shrink-0 desk:gap-14 desk:pt-0">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col items-start gap-3">
              <Pill>{hero.eyebrow}</Pill>
              <h1 className="max-w-133 font-site text-site-mobile-h1 font-medium text-site-ink tab:text-site-h1">
                {hero.title}
                <span className="block font-wordmark font-normal text-site-ink-faint">{hero.accent}</span>
              </h1>
            </div>
            <p className="max-w-xl text-site-body text-site-ink-2">{hero.body}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <SiteButton href={SAMPLE_RUN}>Try the Sample Run</SiteButton>
            <SiteButton href={GITHUB} variant="secondary" external icon={<ArticleIcon className="size-6" />}>
              View on GitHub
            </SiteButton>
          </div>
        </div>
        <div className="relative h-100 overflow-hidden bg-cover bg-center tab:h-153 desk:flex-1">
          <img src={hero.visual} alt="" className="absolute inset-0 size-full object-cover" />
          <div className="site-glow-box absolute inset-x-4 bottom-0 mx-auto flex h-61 max-w-116.5 flex-col items-center gap-2 overflow-hidden rounded-t-control pt-4">
            {hero.notifications.map((n) => (
              <Notification key={n.title} {...n} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function WorksWith() {
  return (
    <section aria-label="Works with" className="flex w-full max-w-site flex-col gap-4 tab:flex-row tab:gap-9">
      <div className="shrink-0 self-start">
        <BracketLabel icon={Target}>Works With</BracketLabel>
      </div>
      <ul className="grid flex-1 grid-cols-2 gap-2.5 tab:grid-cols-3">
        {worksWith.map((logo) => (
          <li
            key={logo.name}
            className="grid h-25 place-items-center border border-site-line bg-site-panel last:col-span-2 tab:last:col-span-1"
          >
            <img src={logo.src} alt={logo.name} className="h-6 w-auto max-w-36 object-contain" />
          </li>
        ))}
      </ul>
    </section>
  );
}
