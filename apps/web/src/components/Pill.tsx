// The green pill eyebrow shared by the landing and the app.

import type { ReactNode } from "react";

/** The green pill eyebrow; a blurred copy behind the text gives it the soft glow. */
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
