import { Factory, Newspaper, UsersThree } from "@phosphor-icons/react";
import { builder, evidence, GITHUB, labs } from "../content";
import { ArrowUpRightIcon, GitHubIcon } from "../icons";
import { BracketLabel, SectionTitle } from "../ui";

export function Builder() {
  return (
    <section
      aria-labelledby="builder-title"
      className="flex w-full justify-center bg-site-accent px-4 py-16 tab:py-20"
    >
      <div className="flex w-full max-w-site flex-col gap-12">
        <div className="flex flex-col justify-between gap-6 tab:flex-row tab:items-start">
          <h2 id="builder-title" className="font-site text-site-mobile-h2 text-site-ink tab:text-site-h2">
            {builder.title}
          </h2>
          <div className="flex max-w-104 flex-col items-start gap-3 tab:items-end">
            <p className="text-site-body text-site-accent-ink">{builder.body}</p>
            <a
              href={GITHUB}
              target="_blank"
              rel="noreferrer"
              className="group inline-flex items-center gap-3 px-2 py-1 text-site-small font-semibold text-site-ink"
            >
              <span className="transition-transform duration-400 ease-out group-hover:translate-x-1">
                View on GitHub
              </span>
              <span className="grid size-6 place-items-center border border-site-chip">
                <ArrowUpRightIcon className="size-4" />
              </span>
            </a>
          </div>
        </div>

        <div className="flex flex-col border border-site-accent-ink/30 tab:flex-row">
          <div className="flex min-h-40 flex-col justify-between border-site-accent-ink/30 p-4 tab:w-72 tab:border-r">
            <BracketLabel icon={UsersThree} tone="accent">
              {builder.label}
            </BracketLabel>
            <p className="text-site-small text-site-accent-ink">{builder.caption}</p>
          </div>
          <div className="hidden flex-1 border-l border-site-accent-ink/30 tab:ml-4 tab:block" />
          <a
            href={builder.profile}
            target="_blank"
            rel="noreferrer"
            className="group flex flex-col bg-site-white tab:w-53"
          >
            <span className="relative block aspect-square overflow-hidden">
              <img
                loading="lazy"
                src={builder.photo}
                alt={builder.name}
                className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
              />
              <span className="absolute right-2 bottom-2 grid size-12 place-items-center rounded-control bg-site-bg/50 text-site-white backdrop-blur-sm">
                <GitHubIcon className="size-7" />
              </span>
            </span>
            <span className="px-2 py-2">
              <span className="block text-site-body font-semibold text-site-accent">{builder.name}</span>
              <span className="block font-mono text-site-tag uppercase text-site-eyebrow">
                {builder.role}
              </span>
            </span>
          </a>
        </div>
      </div>
    </section>
  );
}

export function Evidence() {
  return (
    <section id="evidence" className="flex w-full max-w-site scroll-mt-24 flex-col items-center gap-11">
      <div className="flex flex-col items-center gap-2 text-center">
        <BracketLabel icon={Newspaper}>{evidence.eyebrow}</BracketLabel>
        <SectionTitle>{evidence.title}</SectionTitle>
      </div>
      <ul className="grid w-full gap-4 tab:grid-cols-2 desk:grid-cols-3 desk:px-9">
        {evidence.items.map((item) => (
          <li key={item.href}>
            <a
              href={item.href}
              target="_blank"
              rel="noreferrer"
              className="group flex h-full flex-col bg-site-accent"
            >
              <span className="block overflow-hidden px-16 pt-6">
                <img
                  loading="lazy"
                  src={item.cover}
                  alt={item.alt}
                  style={{ rotate: `${item.tilt}deg` }}
                  className="mx-auto block aspect-[929/1277] w-full object-cover object-top shadow-pop transition-transform duration-500 ease-out group-hover:-translate-y-2"
                />
              </span>
              <span className="relative -mx-px -mt-26 flex flex-1 flex-col border border-site-line bg-site-bg">
                <span className="line-clamp-2 px-3 py-3 text-site-body text-site-ink-2">{item.text}</span>
                <span className="flex items-center justify-between border-t border-site-line bg-site-panel">
                  <span className="px-3 py-3 text-site-body font-semibold text-site-ink">Read Source</span>
                  <span className="grid size-11 place-items-center border-l border-site-line text-site-ink transition-transform duration-400 ease-out group-hover:-rotate-4">
                    <ArrowUpRightIcon className="size-6" />
                  </span>
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Labs() {
  return (
    <section className="flex w-full max-w-site flex-col gap-8 desk:flex-row desk:justify-between desk:gap-12">
      <div className="desk:sticky desk:top-28 desk:h-fit desk:w-95 desk:pt-20">
        <div className="flex flex-col items-start gap-2">
          <BracketLabel icon={Factory}>{labs.eyebrow}</BracketLabel>
          <SectionTitle className="max-w-72">{labs.title}</SectionTitle>
        </div>
      </div>
      <ol className="flex flex-col gap-4 desk:w-151">
        {labs.items.map((lab, i) => (
          <li
            key={lab.tab}
            id={`lab-${i}`}
            className="sticky top-24 scroll-mt-24 overflow-hidden rounded-card border border-site-line bg-site-active"
          >
            <div className="flex overflow-x-auto">
              {labs.items.map((t, j) => (
                <a
                  key={t.tab}
                  href={`#lab-${j}`}
                  aria-current={i === j ? "true" : undefined}
                  className={`flex-1 rounded-t-control border-x border-t border-site-line px-3 py-3 text-center font-mono text-site-small whitespace-nowrap uppercase ${i === j ? "bg-site-active text-site-ink" : "bg-site-bg text-site-ink-2 hover:text-site-ink"}`}
                >
                  {t.tab}
                </a>
              ))}
            </div>
            <div className="p-4 tab:p-6">
              <div className="relative overflow-hidden rounded-control">
                <a
                  href={lab.credit.href}
                  target="_blank"
                  rel="noreferrer"
                  className="absolute top-2 right-2 z-10 bg-site-bg/70 px-2 py-1 font-mono text-site-tag text-site-ink-2 backdrop-blur-sm hover:text-site-ink"
                >
                  Photo: {lab.credit.author}, {lab.credit.license}, halftone
                </a>
                <img
                  loading="lazy"
                  src={lab.image}
                  alt={lab.alt}
                  className="aspect-[555/350] w-full object-cover"
                />
                <div className="absolute right-0 bottom-0 left-0 rounded-tr-control bg-site-active px-4 pt-4 pb-1 tab:right-auto tab:left-23 tab:w-auto">
                  <h3 className="text-site-h4 text-site-ink tab:text-site-h3">{lab.title}</h3>
                  <p className="mt-2 max-w-104 text-site-small text-site-ink-2">{lab.body}</p>
                </div>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
