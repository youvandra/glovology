import { Handshake } from "@phosphor-icons/react";
import { Wordmark } from "../../../components/Wordmark";
import { cta, footer, GITHUB, SAMPLE_RUN } from "../content";
import { GitHubIcon } from "../icons";
import { BracketLabel, SiteButton } from "../ui";

export function Cta() {
  return (
    <section
      aria-labelledby="cta-title"
      className="flex w-full max-w-site flex-col bg-site-accent tab:flex-row"
    >
      <div className="relative min-h-60 overflow-hidden tab:w-137">
        <img loading="lazy" src={cta.visual} alt="" className="absolute inset-0 size-full object-cover" />
        <p className="relative mt-36 mr-12 bg-site-accent px-4 py-3 text-site-body text-site-ink tab:mt-38 tab:max-w-125 tab:pl-15">
          {cta.note}
        </p>
      </div>
      <div className="flex flex-1 flex-col justify-between gap-12 p-4 pb-8 tab:p-8">
        <div className="flex flex-col items-start gap-3">
          <BracketLabel icon={Handshake} tone="accent">
            {cta.eyebrow}
          </BracketLabel>
          <h2 id="cta-title" className="font-site text-site-mobile-h2 text-site-ink tab:text-site-h1">
            {cta.title}
          </h2>
        </div>
        <div className="flex flex-col gap-4 tab:flex-row">
          <div className="flex-1 [&>a]:w-full">
            <SiteButton href={GITHUB} variant="onAccent" external>
              View on GitHub
            </SiteButton>
          </div>
          <div className="flex-1 [&>a]:w-full">
            <SiteButton href={SAMPLE_RUN}>Try the Sample Run</SiteButton>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="relative w-full overflow-hidden px-4 pt-10 pb-6 tab:px-6">
      <picture>
        <source media="(min-width: 50.625rem)" srcSet={footer.bg} />
        <img
          loading="lazy"
          src={footer.bgMobile}
          alt=""
          className="absolute inset-x-0 bottom-0 w-full object-cover"
        />
      </picture>
      <div className="relative mx-auto flex max-w-site flex-col gap-6">
        <div className="grid border-site-line bg-site-panel tab:grid-cols-[1.1fr_1fr_1fr_1fr]">
          <div className="flex flex-col gap-6 border border-site-line p-8">
            <a href="#top" aria-label="Glovology home">
              <Wordmark size="footer" />
            </a>
            <p className="max-w-64 text-site-body text-site-ink-2">{footer.tagline}</p>
          </div>
          {footer.columns.map((col) => (
            <div key={col.title} className="-ml-px flex flex-col border border-site-line">
              <p className="border-b border-site-line bg-site-bg px-3 py-3 font-mono text-site-tag font-semibold uppercase text-site-ink">
                {col.title}
              </p>
              {col.links.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  {...(link.href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
                  className="border-b border-site-line px-3 py-3.5 text-site-body text-site-ink-2 transition-colors duration-200 last:border-b-0 hover:text-site-ink"
                >
                  {link.label}
                </a>
              ))}
            </div>
          ))}
          <div className="-ml-px flex flex-col self-start border border-site-line">
            <p className="border-b border-site-line bg-site-bg px-3 py-3 font-mono text-site-tag font-semibold uppercase text-site-ink">
              Social
            </p>
            <a
              href={GITHUB}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 px-2 py-2 text-site-body text-site-ink-2 transition-colors duration-200 hover:text-site-ink"
            >
              <span className="grid size-8 place-items-center border border-site-line bg-site-chip">
                <GitHubIcon className="size-5" />
              </span>
              GitHub
            </a>
          </div>
        </div>
        <div className="border border-site-line bg-site-panel">
          <p className="border-b border-site-line px-4 py-4 text-site-small text-site-ink-2">
            {footer.copyright}
          </p>
          <p className="flex items-center gap-2 px-5 py-3 font-mono text-site-tag font-semibold uppercase text-site-ink-2">
            {footer.credit.label}
            <img loading="lazy" src={footer.credit.avatar} alt="" className="size-6 rounded-pill" />
            {footer.credit.name}
          </p>
        </div>
      </div>
    </footer>
  );
}
