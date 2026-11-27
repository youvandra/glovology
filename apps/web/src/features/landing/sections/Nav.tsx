import { useEffect, useState } from "react";
import { nav, SAMPLE_RUN } from "../content";
import { LogoMark } from "../icons";
import { SiteButton } from "../ui";

export function Wordmark({ size = "nav" }: { size?: "nav" | "footer" }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-site-ink">
      <LogoMark className={size === "nav" ? "h-8 w-8.5" : "h-10 w-11"} />
      <span className={`font-wordmark ${size === "nav" ? "text-site-h4" : "text-site-h3"}`}>Glovology</span>
    </span>
  );
}

function MenuButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-controls="site-menu"
      aria-label={open ? "Close menu" : "Open menu"}
      className="grid size-9 place-items-center border border-site-line bg-site-panel text-site-ink"
    >
      <span className="relative block h-3 w-4.5">
        <span
          className={`absolute left-0 h-px w-full bg-current transition-transform duration-300 ease-out ${open ? "top-1.5 rotate-45" : "top-0"}`}
        />
        <span
          className={`absolute left-0 h-px w-full bg-current transition-transform duration-300 ease-out ${open ? "top-1.5 -rotate-45" : "top-3"}`}
        />
      </span>
    </button>
  );
}

export function Nav() {
  const [open, setOpen] = useState(false);

  // Close the phone menu when the layout grows past it.
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 68.75rem)");
    const close = () => wide.matches && setOpen(false);
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-20 flex justify-center">
      <div className="w-full max-w-site border-x border-b border-site-line bg-site-bg">
        <div className="flex h-19 items-center justify-between gap-6 px-4 tab:px-8">
          <a href="#top" aria-label="Glovology home">
            <Wordmark />
          </a>
          <nav aria-label="Main" className="hidden items-center desk:flex">
            <a
              href="#top"
              aria-current="page"
              className="rounded-control border border-site-line px-3.5 py-2 text-site-small font-semibold text-site-ink"
            >
              Home
            </a>
            {nav.map((item) => (
              <a
                key={item.label}
                href={item.href}
                {...("external" in item ? { target: "_blank", rel: "noreferrer" } : {})}
                className="-ml-px border border-site-line px-3.5 py-2 text-site-small font-semibold text-site-ink-2 transition-colors duration-200 hover:text-site-ink"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="hidden desk:block">
            <SiteButton href={SAMPLE_RUN} variant="nav" small>
              Try the Sample Run
            </SiteButton>
          </div>
          <div className="desk:hidden">
            <MenuButton open={open} onClick={() => setOpen((o) => !o)} />
          </div>
        </div>
        <div
          id="site-menu"
          className={`grid transition-[grid-template-rows] duration-300 ease-out desk:hidden ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
        >
          <div className="overflow-hidden">
            <div className="flex flex-col gap-2 border-t border-site-line bg-site-panel p-2">
              {nav.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  {...("external" in item ? { target: "_blank", rel: "noreferrer" } : {})}
                  className="bg-site-bg px-2 py-3 text-site-body text-site-ink"
                >
                  {item.label}
                </a>
              ))}
              <a
                href={SAMPLE_RUN}
                className="bg-site-ink px-2 py-3 text-site-body font-semibold text-site-bg"
              >
                Try the Sample Run
              </a>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
