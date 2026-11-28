// The Glovology mark and name, shared by the landing and the companion app.

import type { SVGProps } from "react";
export function LogoMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 34 32" fill="none" aria-hidden="true" {...props}>
      <path
        d="M 29 12.425 L 28.988 12.425 M 5.012 12.425 L 5 12.425 M 17.006 28.025 L 16.994 28.025 M 11.667 26.825 C 7.968 25.025 5.452 21.46 5 17.378 M 22.333 26.825 C 26.032 25.025 28.548 21.46 29 17.378 M 9.267 6.733 C 13.687 3.123 20.046 3.123 24.467 6.733 M 21.8 16.025 C 21.8 18.676 19.651 20.825 17 20.825 C 14.349 20.825 12.2 18.676 12.2 16.025 C 12.2 13.374 14.349 11.225 17 11.225 C 19.651 11.225 21.8 13.374 21.8 16.025 Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Wordmark({ size = "nav" }: { size?: "nav" | "footer" }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-site-ink">
      <LogoMark className={size === "nav" ? "h-8 w-8.5" : "h-10 w-11"} />
      <span className={`font-wordmark ${size === "nav" ? "text-site-h4" : "text-site-h3"}`}>Glovology</span>
    </span>
  );
}
