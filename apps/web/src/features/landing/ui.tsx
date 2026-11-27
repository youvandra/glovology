// Building blocks shared by the landing sections, matching the Framer components:
// the bracket label, the blue eyebrow pill, and the button with its rising fill on hover.

import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { ArrowUpRightIcon } from "./icons";

/** Corner brackets around a mono label ("THE PROBLEM", "HOW IT WORKS"). */
export function BracketLabel({
  icon: Icon,
  children,
  tone = "dark",
}: {
  icon: PhosphorIcon;
  children: ReactNode;
  tone?: "dark" | "blue";
}) {
  const ink = tone === "blue" ? "text-site-blue-ink" : "text-site-ink-2";
  return (
    <span className={`site-brackets inline-flex items-center gap-2 px-2 py-1.5 ${ink}`}>
      <Icon size={24} weight="light" className="opacity-80" aria-hidden />
      <span className="font-mono text-site-tag-l uppercase">{children}</span>
    </span>
  );
}

/** The blue pill eyebrow; a blurred copy behind the text gives it the soft glow. */
export function Pill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-pill bg-site-eyebrow-fill px-3 py-2">
      <span className="relative font-mono text-site-tag font-medium uppercase text-site-eyebrow">
        <span aria-hidden className="site-glow absolute inset-0">
          {children}
        </span>
        <span className="relative">{children}</span>
      </span>
    </span>
  );
}

type Variant = "primary" | "secondary" | "onBlue" | "nav";

const look: Record<Variant, { box: string; fill: string; text: string; frame: string }> = {
  primary: {
    box: "bg-site-ink text-site-bg border-site-stroke",
    fill: "bg-site-white",
    text: "opacity-80 group-hover:opacity-100",
    frame: "border-site-chip bg-site-bg/10",
  },
  secondary: {
    box: "bg-site-button text-site-ink border-site-stroke",
    fill: "bg-site-bg",
    text: "",
    frame: "border-site-chip",
  },
  onBlue: {
    box: "bg-site-button text-site-ink border-site-stroke",
    fill: "bg-site-blue",
    text: "",
    frame: "border-site-chip",
  },
  nav: {
    box: "bg-site-button text-site-ink border-site-stroke",
    fill: "bg-site-bg",
    text: "",
    frame: "border-site-chip",
  },
};

/** Text button with an icon cell; on hover a fill rises from the bottom and the label shifts. */
export function SiteButton({
  href,
  children,
  variant = "primary",
  icon,
  external = false,
  small = false,
}: {
  href: string;
  children: ReactNode;
  variant?: Variant;
  icon?: ReactNode;
  external?: boolean;
  small?: boolean;
}) {
  const v = look[variant];
  const cell = small ? "size-9" : "size-11.5";
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      className={`group relative inline-flex items-center justify-between gap-4 overflow-hidden border font-site text-site-body font-semibold ${v.box}`}
    >
      <span
        aria-hidden
        className={`absolute inset-0 translate-y-full transition-transform duration-400 ease-out group-hover:translate-y-0 ${v.fill}`}
      />
      <span
        className={`relative py-3 pr-4 pl-3 transition-[transform,opacity] duration-400 ease-out group-hover:translate-x-1 ${v.text}`}
      >
        {children}
      </span>
      <span className={`relative grid shrink-0 place-items-center border ${cell} ${v.frame}`}>
        <span className="transition-transform duration-400 ease-out group-hover:-rotate-4">
          {icon ?? <ArrowUpRightIcon className="size-6" />}
        </span>
      </span>
    </a>
  );
}

/** Square icon-only link, as on the feature visual ("Icon only - large"). */
export function IconLink({ href, label, children }: { href: string; label: string; children: ReactNode }) {
  return (
    <a
      href={href}
      aria-label={label}
      className="group grid size-13 place-items-center border border-site-button bg-site-bg text-site-ink"
    >
      <span className="transition-transform duration-400 ease-out group-hover:-rotate-8">{children}</span>
    </a>
  );
}

export function SectionTitle({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <h2
      className={`text-balance font-site text-site-mobile-h2 font-medium text-site-ink tab:text-site-h2 desk:text-site-h1 ${className}`}
    >
      {children}
    </h2>
  );
}
